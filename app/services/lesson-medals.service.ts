import { prisma } from "@/app/lib/prisma";
import { notifyAchievement, notifyBadgeLost } from "@/app/lib/notification";
import { NOT_GUEST_USER } from "@/app/lib/guest";
import { EXERCISE_RANK_REASON, lessonMedal, lessonRewardReason } from "@/app/lib/medals";
import { CODING_PREFIX, LEGACY_EXERCISE_PREFIX } from "@/app/lib/coding-rewards";

/**
 * Live lesson medals, one rule for the lesson quiz and the lesson exercises:
 * #1 Gold · #2 Silver · #3–10 Bronze, from the current ranking (pass mark already applied).
 *
 * Medals are stored on Achievement (one row per student + lesson + badge type). Each area only
 * touches its OWN badge types, so a quiz medal and an exercise medal of the same lesson never
 * remove each other. Coins already paid are never taken back.
 */
export type LessonArea = "quiz" | "exercise";

const AREA_TYPES: Record<LessonArea, string[]> = {
  quiz: ["super-master", "master", "pro"],
  exercise: ["exercise-gold", "exercise-silver", "exercise-bronze"],
};

/** Lower = stronger (Gold 1 · Silver 2 · Bronze 3). */
const strengthOf = (area: LessonArea, type: string | null | undefined) => {
  const i = type ? AREA_TYPES[area].indexOf(type) : -1;
  return i === -1 ? 99 : i + 1;
};

/**
 * Which earlier lesson coin rows mean "this medal reward was already paid".
 *  - exercise: only "Exercise Rank #…" rows.
 *  - quiz: every lesson coin row EXCEPT coding solves and exercise medals — the same rows as
 *    before (older quiz rows stay counted), but solving a lesson exercise first no longer
 *    blocks the quiz reward.
 */
const ALREADY_PAID: Record<LessonArea, { reason?: { startsWith: string }; NOT?: { reason: { startsWith: string } }[] }> = {
  exercise: { reason: { startsWith: EXERCISE_RANK_REASON } },
  quiz: {
    NOT: [CODING_PREFIX, LEGACY_EXERCISE_PREFIX, EXERCISE_RANK_REASON].map((p) => ({ reason: { startsWith: p } })),
  },
};

/**
 * Make the stored medals of this lesson match `rankedUserIds` (best first).
 *  - `only`: sync just this student (a guest: ranked against real students, changes nobody else).
 *  - otherwise: the top 10 plus everyone who holds a medal now (real students only).
 * Sends "achievement earned" on a new/better medal and "badge lost" on a weaker/removed one.
 */
export async function syncLessonMedals(o: {
  area: LessonArea;
  lessonId: string;
  courseId: string | null;
  rankedUserIds: string[];
  only?: string;
  skip?: string;
}) {
  const types = AREA_TYPES[o.area];
  const existing = await prisma.achievement.findMany({
    where: { lessonId: o.lessonId, badgeType: { in: types }, ...(o.only ? { userId: o.only } : NOT_GUEST_USER) },
    select: { userId: true, badgeType: true, title: true },
  });
  const existingByUser = new Map(existing.map((a) => [a.userId, a]));
  const ids = o.only ? new Set([o.only]) : new Set<string>([...o.rankedUserIds.slice(0, 10), ...existing.map((a) => a.userId)]);
  if (o.skip) ids.delete(o.skip);

  for (const uid of ids) {
    const idx = o.rankedUserIds.indexOf(uid);
    const want = idx === -1 ? null : lessonMedal(o.area, idx + 1);
    const prev = existingByUser.get(uid);
    if ((prev?.badgeType ?? null) === (want?.key ?? null)) continue; // already correct

    if (want) {
      await prisma.achievement.deleteMany({
        where: { userId: uid, lessonId: o.lessonId, badgeType: { in: types.filter((t) => t !== want.key) } },
      });
      await prisma.achievement.upsert({
        where: { userId_lessonId_badgeType: { userId: uid, lessonId: o.lessonId, badgeType: want.key } },
        update: { title: want.label, ...(o.courseId ? { courseId: o.courseId } : {}) },
        create: { userId: uid, title: want.label, badgeType: want.key, lessonId: o.lessonId, courseId: o.courseId },
      });
    } else {
      await prisma.achievement.deleteMany({ where: { userId: uid, lessonId: o.lessonId, badgeType: { in: types } } });
    }

    const prevStrength = strengthOf(o.area, prev?.badgeType);
    const newStrength = strengthOf(o.area, want?.key);
    if (prev && newStrength > prevStrength) {
      notifyBadgeLost({
        userId: uid,
        lessonId: o.lessonId,
        oldBadge: prev.title,
        newBadge: want?.label || "None",
        newRank: idx === -1 ? 11 : idx + 1,
        area: o.area,
      }).catch(() => {});
    } else if (want && newStrength < prevStrength) {
      notifyAchievement({ userId: uid, title: want.label, badgeType: want.key, lessonId: o.lessonId, courseId: o.courseId ?? undefined }).catch(() => {});
    }
  }
}

/**
 * One-time coins for a lesson medal (first medal in this lesson and area only).
 * Serialised per student + lesson + area, so two quick submits can't both pay.
 * Returns the coins paid now (0 when already paid or no medal).
 */
export async function payLessonMedalCoins(o: {
  area: LessonArea; userId: string; lessonId: string; courseId: string | null; rank: number;
}): Promise<number> {
  const medal = lessonMedal(o.area, o.rank);
  if (!medal) return 0;
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`lesson-medal:${o.area}:${o.userId}:${o.lessonId}`}))`;
    const already = await tx.coinTransaction.findFirst({
      where: { userId: o.userId, lessonId: o.lessonId, type: "EARNED", ...ALREADY_PAID[o.area] },
      select: { id: true },
    });
    if (already) return 0;
    await tx.userCoins.upsert({
      where: { userId: o.userId },
      update: { totalCoins: { increment: medal.coins } },
      create: { userId: o.userId, totalCoins: medal.coins },
    });
    await tx.coinTransaction.create({
      data: {
        userId: o.userId, type: "EARNED", coins: medal.coins,
        reason: lessonRewardReason(o.area, o.rank),
        lessonId: o.lessonId,
        ...(o.courseId ? { courseId: o.courseId } : {}),
      },
    });
    return medal.coins;
  });
}
