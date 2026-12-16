/**
 * Reward for solving a coding problem: Code Arena problems and lesson coding exercises
 * (both are rows of the Exercise table). The rules are in app/lib/coding-points.ts.
 *
 *  - Points and coins come from the problem's difficulty in the database, never from the app.
 *  - Paid once per student per problem. A student who already has an older reward for the
 *    problem ("Coding:" or "CodingLB:") is not paid again.
 *  - A lock per problem makes two quick submits (or two apps calling at once) pay only once,
 *    and keeps the solve order (rank) correct.
 *  - Custom "My Own" problems are not in the database, so they never get a reward.
 *
 * Used by POST /api/code/submit (the server ran every test), POST /api/coding-score/earn and
 * POST /api/coding-problems/leaderboard (Code Arena on the apps and the website).
 */
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { NOT_GUEST_USER } from "@/app/lib/guest";
import { notifyCodingSolved } from "@/app/lib/notification";
import {
  CODING_PREFIX, LEGACY_EXERCISE_PREFIX, PRACTICE_LESSON_TITLE,
  codingReason, coinsFor, difficultyLabel, normalizeDifficulty, pointsFor, type CodingKind,
} from "@/app/lib/coding-points";

export interface CodingReward {
  alreadyRewarded: boolean;
  /** Points and coins for this problem (also when it was already rewarded, for display). */
  points: number;
  coinsAwarded: number;
  /** Solve order among students (first solve only), null when already rewarded. */
  rank: number | null;
  kind: CodingKind;
  title: string;
  difficulty: string;
}

/** Where-filter for every reward row of one problem (new and old formats). */
export const rewardRowsFor = (exerciseId: string) => ({
  type: "EARNED",
  OR: [
    { reason: { startsWith: `${CODING_PREFIX}${exerciseId} ` } },
    { reason: { startsWith: `${LEGACY_EXERCISE_PREFIX}${exerciseId} ` } },
  ],
});

/** Reward the first solve of a real coding problem. Null when the id is not a coding problem. */
export async function awardCodingSolve(userId: string, exerciseId: string): Promise<CodingReward | null> {
  const id = String(exerciseId || "").trim();
  if (!id || id.startsWith("my-")) return null;

  const ex = await prisma.exercise.findUnique({
    where: { id },
    select: {
      id: true, title: true, difficulty: true, type: true, lessonId: true,
      lesson: { select: { title: true, module: { select: { title: true, courseId: true, course: { select: { title: true } } } } } },
    },
  });
  if (!ex || ex.type !== "coding") return null;

  const kind: CodingKind = ex.lesson?.title === PRACTICE_LESSON_TITLE ? "arena" : "exercise";
  const difficulty = normalizeDifficulty(ex.difficulty);
  const points = pointsFor(difficulty);
  const coins = coinsFor(difficulty);
  const title = ex.title || "Coding problem";
  const courseId = kind === "exercise" ? ex.lesson?.module?.courseId ?? null : null;

  const result = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`coding-reward:${id}`}))`;
    const existing = await tx.coinTransaction.findFirst({ where: { userId, ...rewardRowsFor(id) }, select: { id: true } });
    if (existing) return { alreadyRewarded: true, rank: null as number | null };

    // Guests don't count, so a visitor never pushes a real student down the solve order.
    const before = await tx.coinTransaction.count({ where: { ...rewardRowsFor(id), ...NOT_GUEST_USER } });
    await tx.userCoins.upsert({
      where: { userId },
      update: { totalCoins: { increment: coins } },
      create: { userId, totalCoins: coins },
    });
    await tx.coinTransaction.create({
      data: {
        userId, type: "EARNED", coins,
        reason: codingReason({ exerciseId: id, kind, title, difficulty }),
        ...(kind === "exercise" && ex.lessonId ? { lessonId: ex.lessonId } : {}),
        ...(courseId ? { courseId } : {}),
      },
    });
    return { alreadyRewarded: false, rank: before + 1 };
  });

  if (!result.alreadyRewarded) {
    const where = kind === "arena"
      ? "Code Arena"
      : [ex.lesson?.module?.course?.title, ex.lesson?.module?.title, ex.lesson?.title].filter(Boolean).join(" › ") || "Lesson exercise";
    notifyCodingSolved({
      userId, problemId: id, problemTitle: title, where, difficulty: difficultyLabel(difficulty), points, coins,
    }).catch((err) => logger.warn("coding-reward", "notify_failed", { error: err instanceof Error ? err.message : "Unknown" }));
  }

  return {
    alreadyRewarded: result.alreadyRewarded,
    points,
    coinsAwarded: result.alreadyRewarded ? 0 : coins,
    rank: result.rank,
    kind,
    title,
    difficulty,
  };
}
