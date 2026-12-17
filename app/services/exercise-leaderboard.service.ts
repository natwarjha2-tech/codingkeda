import { prisma } from "@/app/lib/prisma";
import { isGuestRole, realUsersOr } from "@/app/lib/guest";
import { lessonMedal } from "@/app/lib/medals";
import { PRACTICE_LESSON_TITLE } from "@/app/lib/coding-rewards";
import { payLessonMedalCoins, syncLessonMedals } from "@/app/services/lesson-medals.service";

/**
 * Lesson exercise medals (🥇 Exercise Gold · 🥈 Silver · 🥉 Bronze), like the lesson quiz medals.
 *
 * Score of ONE exercise (0–100), from the student's best submission:
 *   - coding with test cases: % of test cases passed (all passed = 100)
 *   - theory (AI checked) or coding without test cases: passed = 100, else 0
 *   - not submitted: 0
 * Lesson score = average over ALL exercises of the lesson.
 * A medal needs: every exercise submitted at least once AND lesson score ≥ 60%.
 * Order: score (high first) → fewer submissions → reached that score earlier.
 * Code Arena problems (the practice lesson) are not part of this.
 */
export const EXERCISE_PASS_PERCENT = 60;

interface Sub { userId: string; exerciseId: string; passed: boolean; output: string | null; createdAt: Date }

export interface LessonExerciseEntry {
  userId: string;
  score: number;
  attempted: number;
  submissions: number;
  /** When the student reached their current score (latest best-score moment). */
  reachedAt: Date;
}

/** Score (0–100) of one submission. Test results are saved as "TC1: accepted | TC2: wrong_answer". */
export function submissionScore(s: { passed: boolean; output: string | null }): number {
  if (s.passed) return 100;
  const tests = (s.output ?? "").split("|").map((p) => p.trim()).filter((p) => /^TC\d+:/.test(p));
  if (tests.length === 0) return 0;
  const ok = tests.filter((p) => /:\s*accepted$/.test(p)).length;
  return Math.round((ok / tests.length) * 100);
}

/** Lesson exercise score per student. `subs` must be oldest first. */
function scoreByUser(exerciseIds: string[], subs: Sub[]): Map<string, LessonExerciseEntry> {
  const best = new Map<string, Map<string, { score: number; at: Date }>>();
  const count = new Map<string, number>();
  for (const s of subs) {
    count.set(s.userId, (count.get(s.userId) ?? 0) + 1);
    let mine = best.get(s.userId);
    if (!mine) { mine = new Map(); best.set(s.userId, mine); }
    const score = submissionScore(s);
    const prev = mine.get(s.exerciseId);
    if (!prev || score > prev.score) mine.set(s.exerciseId, { score, at: s.createdAt });
  }
  const out = new Map<string, LessonExerciseEntry>();
  for (const [userId, mine] of best) {
    let sum = 0;
    let reachedAt = new Date(0);
    for (const b of mine.values()) {
      sum += b.score;
      if (b.at > reachedAt) reachedAt = b.at;
    }
    out.set(userId, {
      userId,
      score: Math.round(sum / Math.max(1, exerciseIds.length)),
      attempted: mine.size,
      submissions: count.get(userId) ?? 0,
      reachedAt,
    });
  }
  return out;
}

const SUB_SELECT = { userId: true, exerciseId: true, passed: true, output: true, createdAt: true } as const;

/** The lesson's exercises, or null when the lesson has none or is the Code Arena practice lesson. */
async function lessonExercises(lessonId: string) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: { title: true, module: { select: { courseId: true } }, exercises: { select: { id: true } } },
  });
  if (!lesson || lesson.title === PRACTICE_LESSON_TITLE || lesson.exercises.length === 0) return null;
  return { courseId: lesson.module?.courseId ?? null, exerciseIds: lesson.exercises.map((e) => e.id) };
}

/** Students who qualify for a medal in this lesson, best first. */
export async function rankLessonExercises(lessonId: string, viewerId?: string | null) {
  const info = await lessonExercises(lessonId);
  if (!info) return null;
  const subs = await prisma.exerciseSubmission.findMany({
    where: { exerciseId: { in: info.exerciseIds }, ...realUsersOr(viewerId) },
    select: SUB_SELECT,
    orderBy: { createdAt: "asc" },
  });
  const ranked = [...scoreByUser(info.exerciseIds, subs).values()]
    .filter((e) => e.attempted === info.exerciseIds.length && e.score >= EXERCISE_PASS_PERCENT)
    .sort((a, b) =>
      b.score - a.score ||
      a.submissions - b.submissions ||
      a.reachedAt.getTime() - b.reachedAt.getTime());
  return { ...info, ranked };
}

/**
 * After a lesson exercise submission: update the lesson's exercise medals and pay the
 * one-time medal coins to this student. Never throws (a reward problem must not fail a submit).
 */
export async function recalculateExerciseMedals(userId: string, exerciseId: string) {
  try {
    const ex = await prisma.exercise.findUnique({ where: { id: exerciseId }, select: { lessonId: true } });
    if (!ex) return null;
    const me = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
    const guest = isGuestRole(me?.role);
    // A guest is ranked against real students; real students are ranked without guests.
    const board = await rankLessonExercises(ex.lessonId, guest ? userId : null);
    if (!board) return null;
    const rankedIds = board.ranked.map((e) => e.userId);
    await syncLessonMedals({
      area: "exercise", lessonId: ex.lessonId, courseId: board.courseId, rankedUserIds: rankedIds,
      ...(guest ? { only: userId } : {}),
    });
    const idx = rankedIds.indexOf(userId);
    if (idx === -1) return { rank: null, medal: null, coinsAwarded: 0 };
    const rank = idx + 1;
    const coinsAwarded = await payLessonMedalCoins({ area: "exercise", userId, lessonId: ex.lessonId, courseId: board.courseId, rank });
    return { rank, medal: lessonMedal("exercise", rank)?.key ?? null, coinsAwarded };
  } catch {
    return null;
  }
}

/** This student's exercise score (%) in each of these lessons (for the achievement card). */
export async function myExerciseScores(userId: string, lessonIds: string[]): Promise<Record<string, number>> {
  if (lessonIds.length === 0) return {};
  const exercises = await prisma.exercise.findMany({ where: { lessonId: { in: lessonIds } }, select: { id: true, lessonId: true } });
  const subs = await prisma.exerciseSubmission.findMany({
    where: { userId, exerciseId: { in: exercises.map((e) => e.id) } },
    select: SUB_SELECT,
    orderBy: { createdAt: "asc" },
  });
  const out: Record<string, number> = {};
  for (const lessonId of lessonIds) {
    const ids = exercises.filter((e) => e.lessonId === lessonId).map((e) => e.id);
    const idSet = new Set(ids);
    out[lessonId] = scoreByUser(ids, subs.filter((s) => idSet.has(s.exerciseId))).get(userId)?.score ?? 0;
  }
  return out;
}
