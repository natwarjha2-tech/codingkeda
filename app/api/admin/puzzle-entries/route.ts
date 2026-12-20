import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAdmin } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { PUZZLE_CONTEST } from "@/app/lib/puzzle/contest";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/puzzle-entries — admin only.
 * ?sort=rank (default: most correct, then least time in ms) | newest
 * ?page= &limit= (max 200)
 * Each row also says whether the parent is verified and whether the row is tied
 * (same score AND same time) with another entry — ties get one more challenge.
 */
export async function GET(req: NextRequest) {
  const { error } = requireAdmin(req);
  if (error) return error;

  try {
    const sp = req.nextUrl.searchParams;
    const sort = sp.get("sort") === "newest" ? "newest" : "rank";
    const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(sp.get("limit") || "50", 10) || 50));
    const skip = (page - 1) * limit;

    const orderBy = sort === "newest"
      ? [{ createdAt: "desc" as const }]
      : [{ score: "desc" as const }, { timeTakenMs: "asc" as const }, { createdAt: "asc" as const }];

    const [total, perfect, rows] = await Promise.all([
      prisma.puzzleEntry.count(),
      prisma.puzzleEntry.count({ where: { score: PUZZLE_CONTEST.questionCount } }),
      prisma.puzzleEntry.findMany({
        orderBy, skip, take: limit,
        select: {
          id: true, userId: true, studentName: true, studentClass: true, parentName: true, parentPhone: true,
          email: true, score: true, total: true, timeTakenMs: true, createdAt: true,
        },
      }),
    ]);

    // Parent verified = the verified parent email still equals the student's current parent email.
    const ids = rows.map((r) => r.userId);
    const [consents, students] = await Promise.all([
      prisma.parentConsent.findMany({ where: { userId: { in: ids } }, select: { userId: true, verifiedEmail: true } }),
      prisma.student.findMany({ where: { userId: { in: ids } }, select: { userId: true, parentEmail: true } }),
    ]);
    const verifiedEmail = new Map(consents.map((c) => [c.userId, (c.verifiedEmail || "").toLowerCase()]));
    const parentEmail = new Map(students.map((s) => [s.userId, (s.parentEmail || "").toLowerCase()]));

    // Ties: other entries with exactly the same score and time.
    const pairs = Array.from(new Set(rows.map((r) => `${r.score}:${r.timeTakenMs}`)));
    const tieCounts = new Map<string, number>();
    await Promise.all(pairs.map(async (k) => {
      const [score, timeTakenMs] = k.split(":").map(Number);
      tieCounts.set(k, await prisma.puzzleEntry.count({ where: { score, timeTakenMs } }));
    }));

    const entries = rows.map((r, i) => {
      const pe = parentEmail.get(r.userId) || "";
      return {
        ...r,
        rank: sort === "rank" ? skip + i + 1 : null,
        parentVerified: !!pe && verifiedEmail.get(r.userId) === pe,
        tied: (tieCounts.get(`${r.score}:${r.timeTakenMs}`) || 0) > 1,
      };
    });

    return apiSuccess({ total, perfect, page, limit, sort, entries });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
