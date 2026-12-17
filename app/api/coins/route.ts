import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { friendlyCoinReason } from "@/app/lib/medals";
import { coinActivityCard } from "@/app/lib/activity-card";

/**
 * GET /api/coins[?limit=50&before=<ISO>]
 * Get user's total coins + recent transactions (+ nextCursor for the next page, or null).
 * Each transaction also has `card` (app/lib/activity-card.ts): the one card shape every app draws.
 */
export async function GET(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    // Get or create UserCoins record
    let userCoins = await prisma.userCoins.findUnique({
      where: { userId: user!.userId },
    });

    if (!userCoins) {
      // Upsert, not create: the classroom can ask for coins twice at the same
      // moment for a brand-new student, and two creates would hit the unique
      // userId ("Unique constraint failed"). Never changes an existing balance.
      userCoins = await prisma.userCoins.upsert({
        where: { userId: user!.userId },
        update: {},
        create: { userId: user!.userId, totalCoins: 0 },
      });
    }

    // Recent transactions, newest first: 20 by default (older apps), up to 50 per page with
    // ?limit=…&before=<ISO date of the last row shown> for "Load more".
    // A 0-coin row (an old solve-order rank after the 10th) is not a coin reward, so it is not listed.
    const params = req.nextUrl.searchParams;
    const limit = Math.min(50, Math.max(1, parseInt(params.get("limit") || "", 10) || 20));
    const before = params.get("before");
    const beforeDate = before ? new Date(before) : null;
    const rawTransactions = await prisma.coinTransaction.findMany({
      where: {
        userId: user!.userId,
        coins: { not: 0 },
        ...(beforeDate && !isNaN(beforeDate.getTime()) ? { createdAt: { lt: beforeDate } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: limit,
      select: { id: true, type: true, coins: true, reason: true, createdAt: true, lessonId: true, courseId: true },
    });
    const nextCursor = rawTransactions.length === limit ? rawTransactions[rawTransactions.length - 1].createdAt.toISOString() : null;

    // Resolve Course → Module → Lesson names for transactions that carry a
    // lessonId/courseId (e.g. quiz rank rewards), so the client can show a clear
    // hierarchy of where each coin came from. Transactions without these ids
    // (referral, coupon, coding) simply keep their reason string. One batch query.
    const txLessonIds = Array.from(
      new Set(rawTransactions.map((t) => t.lessonId).filter((v): v is string => !!v))
    );
    const txCourseIds = Array.from(
      new Set(rawTransactions.map((t) => t.courseId).filter((v): v is string => !!v))
    );

    const [lessonRows, courseRows] = await Promise.all([
      txLessonIds.length
        ? prisma.lesson.findMany({
            where: { id: { in: txLessonIds } },
            select: { id: true, title: true, module: { select: { title: true, courseId: true } } },
          })
        : Promise.resolve([]),
      txCourseIds.length
        ? prisma.course.findMany({
            where: { id: { in: txCourseIds } },
            select: { id: true, title: true },
          })
        : Promise.resolve([]),
    ]);

    const lessonMap = new Map(lessonRows.map((l) => [l.id, l]));
    const courseMap = new Map(courseRows.map((c) => [c.id, c.title]));

    const transactions = rawTransactions.map((t) => {
      const lesson = t.lessonId ? lessonMap.get(t.lessonId) : null;
      // Course title: prefer the transaction's courseId, else the lesson's module course.
      const courseTitle =
        (t.courseId && courseMap.get(t.courseId)) ||
        (lesson?.module?.courseId && courseMap.get(lesson.module.courseId)) ||
        null;
      const moduleTitle = lesson?.module?.title || null;
      const lessonTitle = lesson?.title || null;
      return {
        id: t.id,
        type: t.type,
        coins: t.coins,
        reason: friendlyCoinReason(t.reason),
        createdAt: t.createdAt,
        courseTitle,
        moduleTitle,
        lessonTitle,
        // Same card on every app (new field; older apps ignore it).
        card: coinActivityCard({ type: t.type, coins: t.coins, reason: t.reason, place: { courseTitle, moduleTitle, lessonTitle } }),
      };
    });

    // Get achievements
    const achievements = await prisma.achievement.findMany({
      where: { userId: user!.userId },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { id: true, title: true, badgeType: true, lessonId: true, createdAt: true },
    });

    return apiSuccess({ totalCoins: userCoins.totalCoins, transactions, achievements, nextCursor });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
