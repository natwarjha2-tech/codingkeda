import { NextRequest } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiError, apiSuccess } from "@/app/lib/response";
import { isGuestRole } from "@/app/lib/guest";
import { logger } from "@/app/lib/logger";
import { PUZZLE_CONTEST, scoreFinished } from "@/app/lib/puzzle/contest";
import { currentContestState, noteNewParticipant } from "@/app/lib/puzzle/participants";

export const dynamic = "force-dynamic";

const entrySelect = { score: true, total: true, timeTakenMs: true, createdAt: true } as const;

/**
 * POST /api/puzzle/submit — registered students only. Body: { finishToken }.
 * Marks the locked answers and saves ONE entry per account (the first one counts).
 * Student and parent details are copied from the profile filled in at sign-up
 * (parent consent is taken there).
 */
export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error || !user) return error!;
  if (isGuestRole(user.role)) return apiError(403, "Please create a free account to submit your answers.");

  const body = await req.json().catch(() => null);
  const r = scoreFinished(body?.finishToken);
  if ("error" in r) return apiError(400, r.error);
  if (r.finishedAt < Date.parse(PUZZLE_CONTEST.startsAt) && process.env.PUZZLE_ALWAYS_OPEN !== "1") return apiError(400, "The contest hadn't started when these answers were given.");
  // After the close date entries are still accepted until the minimum number of students has taken part.
  if (r.finishedAt > Date.parse(PUZZLE_CONTEST.closesAt) && (await currentContestState(r.finishedAt)) === "closed") return apiError(400, "These answers were given after the contest closed.");

  try {
    const existing = await prisma.puzzleEntry.findUnique({ where: { userId: user.userId }, select: entrySelect });
    if (existing) return apiSuccess({ alreadySubmitted: true, entry: existing });

    const [account, student] = await Promise.all([
      prisma.user.findUnique({ where: { id: user.userId }, select: { name: true, email: true } }),
      prisma.student.findUnique({
        where: { userId: user.userId },
        select: { studentName: true, name: true, studentGrade: true, parentName: true, parentContact: true, phone: true },
      }),
    ]);
    const entry = await prisma.puzzleEntry.create({
      data: {
        userId: user.userId,
        studentName: (student?.studentName || student?.name || account?.name || "").slice(0, 100),
        studentClass: (student?.studentGrade || "").slice(0, 20),
        parentName: (student?.parentName || "").slice(0, 100),
        parentPhone: (student?.parentContact || student?.phone || "").slice(0, 20),
        email: (account?.email || user.email || "").slice(0, 150),
        score: r.score, total: r.total, timeTakenMs: Math.min(r.timeTakenMs, 2_147_483_647),
        questionIds: r.questionIds, answers: r.answers,
      },
      select: entrySelect,
    });
    noteNewParticipant();
    logger.info("puzzle", "entry_saved", { score: r.score });
    return apiSuccess({ alreadySubmitted: false, entry }, 201);
  } catch (err) {
    // Two submits at the same moment: the first one is kept.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const existing = await prisma.puzzleEntry.findUnique({ where: { userId: user.userId }, select: entrySelect });
      if (existing) return apiSuccess({ alreadySubmitted: true, entry: existing });
    }
    logger.error("puzzle", "submit_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not save your answers. Please try again.");
  }
}

/** GET /api/puzzle/submit — this student's entry, if they have taken part. */
export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error || !user) return error!;
  if (isGuestRole(user.role)) return apiSuccess({ entry: null });
  const entry = await prisma.puzzleEntry.findUnique({ where: { userId: user.userId }, select: entrySelect }).catch(() => null);
  return apiSuccess({ entry });
}
