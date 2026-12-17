import { prisma } from "@/app/lib/prisma";
import { isGuestRole, realUsersOr } from "@/app/lib/guest";
import { lessonMedal } from "@/app/lib/medals";
import { payLessonMedalCoins, syncLessonMedals } from "@/app/services/lesson-medals.service";

/**
 * Quiz Leaderboard Service
 * 
 * Encapsulates the business logic for:
 * - Calculating quiz rankings per lesson
 * - Awarding coins based on rank
 * - Preventing duplicate awards
 * - Creating achievements
 * 
 * Ranking criteria (in priority order):
 * 1. Score % (correct/total) DESC
 * 2. Correct count DESC
 * 3. Total time ASC (faster = better)
 * 4. Earliest submission ASC (first to achieve = better)
 * 
 * Coin rewards:
 * - Rank 1: 10 coins + "Super Master" badge
 * - Rank 2: 7 coins + "Master" badge
 * - Rank 3-10: 5 coins + "Pro" badge
 * - Rank 11+: No coins
 */

/** Minimum quiz score (%) needed to be ranked and win a medal or coins. */
export const QUIZ_PASS_PERCENT = 60;

export interface LeaderboardResult {
  rank: number | null;
  coinsAwarded: number;
  badge: string | null;
}

export interface LessonQuizEntry {
  userId: string;
  score: number;
  correctCount: number;
  totalTime: number;
  earliestSubmit: Date;
}

/**
 * Everyone who attempted this lesson's quiz, best first (no pass mark applied).
 *  - Each question counts from the student's FIRST answer to it; retries are practice.
 *  - The score is out of ALL questions in the lesson quiz.
 *  - Order: score, then correct answers, then total time (faster), then earliest.
 */
export async function rankLessonQuiz(lessonId: string, viewerId?: string | null): Promise<{ ranked: LessonQuizEntry[]; questionCount: number }> {
  const quizIds = (await prisma.quiz.findMany({ where: { lessonId }, select: { id: true } })).map((q) => q.id);
  const questionCount = quizIds.length;
  if (questionCount === 0) return { ranked: [], questionCount: 0 };

  const attempts = await prisma.quizAttempt.findMany({
    // Real students only, plus the viewer (so a guest sees their own place).
    where: { quizId: { in: quizIds }, ...realUsersOr(viewerId) },
    select: { userId: true, quizId: true, correct: true, createdAt: true, timeTaken: true },
    orderBy: { createdAt: "asc" },
  });

  const seen = new Set<string>();
  const byUser = new Map<string, { answered: number; correct: number; totalTime: number; earliest: Date }>();
  for (const a of attempts) {
    const key = `${a.userId}:${a.quizId}`;
    if (seen.has(key)) continue; // only the first answer to each question counts
    seen.add(key);
    let u = byUser.get(a.userId);
    if (!u) { u = { answered: 0, correct: 0, totalTime: 0, earliest: a.createdAt }; byUser.set(a.userId, u); }
    u.answered++;
    if (a.correct) u.correct++;
    if (a.timeTaken) u.totalTime += a.timeTaken;
    if (a.createdAt < u.earliest) u.earliest = a.createdAt;
  }

  const ranked = [...byUser.entries()]
    .map(([userId, d]) => ({
      userId,
      score: Math.round((d.correct / Math.max(d.answered, questionCount)) * 100),
      correctCount: d.correct,
      totalTime: d.totalTime,
      earliestSubmit: d.earliest,
    }))
    .sort((a, b) =>
      b.score - a.score ||
      b.correctCount - a.correctCount ||
      a.totalTime - b.totalTime ||
      a.earliestSubmit.getTime() - b.earliestSubmit.getTime());
  return { ranked, questionCount };
}

/**
 * Recalculate lesson leaderboard and award coins if the user qualifies.
 * Safe to call multiple times — prevents duplicate coin awards.
 */
export async function recalculateAndAwardCoins(
  userId: string,
  lessonId: string,
  courseId: string
): Promise<LeaderboardResult> {
  try {
    const me = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const guest = isGuestRole(me?.role);
    // A guest is ranked against real students (to get their own medal/coins);
    // real students are ranked without any guests.
    const { ranked: everyone } = await rankLessonQuiz(lessonId, guest ? userId : null);
    if (everyone.length === 0) return { rank: null, coinsAwarded: 0, badge: null };
    // Only students who score at least the pass mark can win a medal.
    const ranked = everyone.filter((e) => e.score >= QUIZ_PASS_PERCENT);
    const rankedIds = ranked.map((e) => e.userId);

    // Live medals for everyone in this lesson (a student who loses first place moves down now,
    // not only when they next open the quiz). A guest only changes their own medal.
    await syncLessonMedals({ area: "quiz", lessonId, courseId, rankedUserIds: rankedIds, ...(guest ? { only: userId } : {}) });

    const userIndex = rankedIds.indexOf(userId);
    if (userIndex === -1) return { rank: null, coinsAwarded: 0, badge: null }; // below the pass mark

    const rank = userIndex + 1;
    const badge = lessonMedal("quiz", rank)?.key ?? null;
    // Coins: once per lesson, for the first medal only.
    const coinsAwarded = await payLessonMedalCoins({ area: "quiz", userId, lessonId, courseId, rank });
    return { rank, coinsAwarded, badge };
  } catch {
    return { rank: null, coinsAwarded: 0, badge: null };
  }
}
