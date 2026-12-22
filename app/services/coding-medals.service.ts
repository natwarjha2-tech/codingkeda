import { prisma } from "@/app/lib/prisma";
import { MEDALS, codingMedal, friendlyCoinReason, type MedalInfo } from "@/app/lib/medals";
import {
  CODING_PREFIX, LEGACY_EXERCISE_PREFIX, PRACTICE_LESSON_TITLE,
  codingProblemId, coinsFor, normalizeDifficulty, type CodingKind,
} from "@/app/lib/coding-rewards";
import { coinActivityCard, solvedProblemCard, type ActivityCard, type LessonPlace } from "@/app/lib/activity-card";
import { weekKeyOfReason } from "@/app/services/weekly-coding.service";

export interface CodingCoinRecord {
  source: "exercise" | "weekly" | "arena"; text: string; coins: number; at: string; problemId: string | null;
  card: ActivityCard;
}
export interface CodingSubmissionRecord {
  id: string; title: string; difficulty: string; language: string; passed: boolean; status: string; at: string;
  /** "exercise" (lesson), "arena" (Code Arena) or "weekly" (weekly challenge). */
  kind?: "exercise" | "arena" | "weekly";
}

const PRACTICE_LANGS = new Set(["c", "java", "python", "javascript"]);

/**
 * Save a Code Arena / weekly challenge solve for the "My Submissions" list
 * (separate table: lesson XP, progress and leaderboards are not affected).
 * The same solve sent twice within a minute is saved once. Never throws.
 */
export async function recordPracticeSubmission(input: {
  userId: string; exerciseId: string; kind: "arena" | "weekly";
  title: string; difficulty?: string | null; language?: string | null;
}): Promise<void> {
  try {
    const language = input.language && PRACTICE_LANGS.has(input.language) ? input.language : null;
    const recent = await prisma.practiceSubmission.findFirst({
      where: {
        userId: input.userId, exerciseId: input.exerciseId, kind: input.kind, language,
        createdAt: { gte: new Date(Date.now() - 60_000) },
      },
      select: { id: true },
    });
    if (recent) return;
    await prisma.practiceSubmission.create({
      data: {
        userId: input.userId, exerciseId: input.exerciseId, kind: input.kind,
        title: input.title.slice(0, 200), difficulty: input.difficulty ?? null, language, passed: true,
      },
    });
  } catch {
    /* the list is a convenience: never fail the solve because of it */
  }
}
/**
 * One solved coding problem (first solve). `lessonId`/`courseId` are set for lesson
 * exercises so the apps can open the problem again for practice.
 */
export interface CodingSolvedRecord {
  problemId: string; title: string; difficulty: string; kind: CodingKind; at: string;
  lessonId: string | null; courseId: string | null;
  card: ActivityCard;
}

export interface CodingMedalRecord {
  key: string;
  label: string;
  icon: string;
  title: string;
  kind: "exercise" | "weekly";
  rank: number | null;
  coins: number;
  earnedAt: string;
  /** Weekly medals: "2026-W51". */
  weekKey: string | null;
  /** Exercise medals: the lesson of the exercise (for Course › Module › Lesson). */
  lessonId: string | null;
}

export interface CodingSummary {
  badges: CodingMedalRecord[];
  codingCoins: number;
  history: CodingCoinRecord[];
  /** Every solved Code Arena problem and lesson coding exercise, newest first. */
  solved: CodingSolvedRecord[];
}

/**
 * The student's coding medals and coins from coding only.
 * Read from the coin records (and each problem's difficulty), so nothing new is stored and
 * the same numbers show on every device.
 */
export async function getCodingMedals(userId: string): Promise<CodingSummary> {
  const rows = await prisma.coinTransaction.findMany({
    where: {
      userId,
      type: "EARNED",
      OR: [
        { reason: { startsWith: LEGACY_EXERCISE_PREFIX } },
        { reason: { startsWith: "WeeklyCode:" } },
        { reason: { startsWith: CODING_PREFIX } },
      ],
    },
    select: { reason: true, coins: true, createdAt: true, lessonId: true },
    orderBy: { createdAt: "desc" },
  });

  // The problems behind the reward rows: difficulty, Code Arena vs lesson exercise, and its lesson.
  const ids = [...new Set(rows.map((r) => codingProblemId(r.reason)).filter((v): v is string => !!v))];
  const exercises = ids.length
    ? await prisma.exercise.findMany({
        where: { id: { in: ids }, type: "coding" },
        select: {
          id: true, title: true, difficulty: true, lessonId: true,
          lesson: { select: { title: true, module: { select: { title: true, courseId: true, course: { select: { title: true } } } } } },
        },
      })
    : [];
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const kindOf = (id: string): CodingKind => (exMap.get(id)?.lesson?.title === PRACTICE_LESSON_TITLE ? "arena" : "exercise");
  // Course › Module › Lesson of a lesson exercise (nothing for Code Arena problems).
  const placeOf = (id: string | null): LessonPlace => {
    const e = id ? exMap.get(id) : undefined;
    if (!e || kindOf(e.id) === "arena") return {};
    return { courseTitle: e.lesson?.module?.course?.title, moduleTitle: e.lesson?.module?.title, lessonTitle: e.lesson?.title };
  };

  // One entry per solved problem (its first reward row). Rows are newest first, so the last one wins.
  const firstSolve = new Map<string, Date>();
  for (const r of rows) {
    const id = codingProblemId(r.reason);
    if (id && exMap.has(id)) firstSolve.set(id, r.createdAt);
  }
  const solved: CodingSolvedRecord[] = [...firstSolve.entries()]
    .map(([id, at]) => {
      const e = exMap.get(id)!;
      const kind = kindOf(id);
      const title = e.title || "Coding problem";
      const difficulty = normalizeDifficulty(e.difficulty);
      return {
        problemId: id, title, difficulty, kind, at: at.toISOString(),
        lessonId: kind === "exercise" ? e.lessonId : null,
        courseId: kind === "exercise" ? e.lesson?.module?.courseId ?? null : null,
        card: solvedProblemCard({ kind, title, difficulty, coins: coinsFor(difficulty), place: placeOf(id) }),
      };
    })
    .sort((a, b) => +new Date(b.at) - +new Date(a.at));

  const codingCoins = rows.reduce((s, r) => s + r.coins, 0);
  const history: CodingCoinRecord[] = rows
    .filter((r) => r.coins > 0) // a 0-coin row (old solve-order rank after 10th) is not a coin reward
    .map((r) => {
      const problemId = codingProblemId(r.reason);
      return {
        source: r.reason.startsWith("WeeklyCode:") ? "weekly" : problemId && exMap.has(problemId) ? kindOf(problemId) : "arena",
        text: friendlyCoinReason(r.reason),
        coins: r.coins,
        at: r.createdAt.toISOString(),
        problemId,
        card: coinActivityCard({ type: "EARNED", coins: r.coins, reason: r.reason, place: placeOf(problemId) }),
      };
    });
  const medals = Object.values(MEDALS).filter((m) => m.key.startsWith("coding-") || m.key.startsWith("weekly-"));
  const badges: CodingMedalRecord[] = [];
  for (const r of rows) {
    if (r.reason.startsWith(CODING_PREFIX)) continue; // coins only, no medal
    const rank = Number(/Rank #(\d+)/.exec(r.reason)?.[1] ?? 0) || null;
    let m: MedalInfo | undefined = medals.find((x) => r.reason.includes(` ${x.label} `) || r.reason.includes(`— ${x.label}`));
    if (!m && r.reason.startsWith("WeeklyCode:")) m = MEDALS["weekly-solver"]; // older weekly rewards
    if (!m && r.reason.startsWith("CodingLB:")) m = rank ? codingMedal(rank) ?? undefined : undefined; // older exercise rewards
    if (!m) continue;
    const parts = r.reason.split(" — ");
    badges.push({
      key: m.key,
      label: m.label,
      icon: m.icon,
      title: parts[parts.length - 1] || "Coding problem",
      kind: r.reason.startsWith("WeeklyCode:") ? "weekly" : "exercise",
      rank,
      coins: r.coins,
      earnedAt: r.createdAt.toISOString(),
      weekKey: weekKeyOfReason(r.reason),
      lessonId: r.lessonId ?? null,
    });
  }
  return { badges, codingCoins, history, solved };
}

/** The student's recent code submissions (lesson exercises, Code Arena and weekly challenge solves), newest first. */
export async function getCodingSubmissions(userId: string, take = 100): Promise<CodingSubmissionRecord[]> {
  const [rows, practice] = await Promise.all([
    prisma.exerciseSubmission.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: {
        id: true, passed: true, status: true, language: true, createdAt: true,
        exercise: { select: { title: true, difficulty: true } },
      },
    }),
    // Code Arena + weekly challenge solves (separate table, see recordPracticeSubmission).
    prisma.practiceSubmission.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      take,
      select: { id: true, kind: true, title: true, difficulty: true, language: true, passed: true, createdAt: true },
    }),
  ]);
  const lesson: CodingSubmissionRecord[] = rows.map((r) => ({
    id: r.id,
    title: r.exercise?.title ?? "Coding exercise",
    difficulty: r.exercise?.difficulty ?? "",
    language: r.language ?? "",
    passed: r.passed,
    status: r.status,
    at: r.createdAt.toISOString(),
    kind: "exercise",
  }));
  const other: CodingSubmissionRecord[] = practice.map((r) => ({
    id: r.id,
    title: r.title,
    difficulty: r.difficulty ?? "",
    language: r.language ?? "",
    passed: r.passed,
    status: "accepted",
    at: r.createdAt.toISOString(),
    kind: r.kind === "weekly" ? "weekly" : "arena",
  }));
  return [...lesson, ...other].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0)).slice(0, take);
}
