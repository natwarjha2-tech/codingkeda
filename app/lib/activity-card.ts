/**
 * "Activity card" — ONE shape for everything a student earned or did, used by every list
 * that shows it (coins history, Code Arena scoreboard, achievements, My Report) on the
 * mobile app, the website and the desktop app. The apps only draw it (Model D "game
 * sticker" card), so the wording and the Course › Module › Lesson path are the same
 * everywhere. Browser-safe (no server imports).
 *
 *   kind   what kind of thing it is (sets the colour in the apps)
 *   icon   big emoji on the card
 *   title  main line ("Print a Star Pattern", "Quiz Gold", weekly: the problem name)
 *   tag    small capital label ("EXERCISE · MEDIUM", "QUIZ · RANK #1")
 *   path   where it happened: 📚 Course › 📦 Module › 🎬 Lesson, or 🏟️ Code Arena › 🎯 Easy,
 *          or 🔥 Weekly Challenge › 📅 Week 51, 2026 › 🧩 Problem. Empty when it has no place.
 *   details extra "Label: value" lines (achievements: Awarded to, Instructor, Quiz score)
 *   coins  coins earned (+) or used (−); 0 when none
 */
import { CODING_PREFIX, LEGACY_EXERCISE_PREFIX, difficultyLabel, parseCodingReason } from "./coding-rewards";
import { EXERCISE_RANK_REASON, MEDALS, codingMedal, lessonMedal, type MedalInfo } from "./medals";

export type ActivityKind = "exercise" | "arena" | "quiz" | "weekly" | "referral" | "mall" | "reward";

export interface ActivityStep { icon: string; label: string }
/** Extra "Label: value" lines under the path (e.g. Awarded to, Instructor, Quiz score). */
export interface ActivityDetail { label: string; value: string }

export interface ActivityCard {
  kind: ActivityKind;
  icon: string;
  title: string;
  tag: string;
  path: ActivityStep[];
  details: ActivityDetail[];
  coins: number;
}

/** Only the details that have a value. */
export function cardDetails(list: { label: string; value?: string | number | null }[]): ActivityDetail[] {
  return list
    .map((d) => ({ label: d.label, value: d.value == null ? "" : String(d.value).replace(/\s+/g, " ").trim() }))
    .filter((d) => d.value);
}

export interface LessonPlace {
  courseTitle?: string | null;
  moduleTitle?: string | null;
  lessonTitle?: string | null;
}

const clean = (v?: string | null) => String(v ?? "").replace(/\s+/g, " ").trim();

/** 📚 Course › 📦 Module › 🎬 Lesson (only the parts that are known). */
export function lessonPath(p: LessonPlace): ActivityStep[] {
  return [
    { icon: "📚", label: clean(p.courseTitle) },
    { icon: "📦", label: clean(p.moduleTitle) },
    { icon: "🎬", label: clean(p.lessonTitle) },
  ].filter((s) => s.label);
}

/** "2026-W51" → "Week 51, 2026". */
export function weekKeyLabel(weekKey: string | null | undefined): string {
  const m = /^(\d{4})-W(\d{1,2})$/.exec(String(weekKey ?? ""));
  return m ? `Week ${Number(m[2])}, ${m[1]}` : "";
}

/** 🔥 Weekly Challenge › 📅 Week 51, 2026 › 🧩 Problem */
export function weeklyPath(weekKey: string | null | undefined, problemTitle?: string | null): ActivityStep[] {
  return [
    { icon: "🔥", label: "Weekly Challenge" },
    { icon: "📅", label: weekKeyLabel(weekKey) },
    { icon: "🧩", label: clean(problemTitle) },
  ].filter((s) => s.label);
}

/** 🏟️ Code Arena › 🎯 Easy */
export function arenaPath(difficulty?: string | null): ActivityStep[] {
  return difficulty ? [{ icon: "🏟️", label: "Code Arena" }, { icon: "🎯", label: difficultyLabel(difficulty) }] : [{ icon: "🏟️", label: "Code Arena" }];
}

/** A solved coding problem (Code Arena or lesson exercise). */
export function solvedProblemCard(o: {
  kind: "arena" | "exercise"; title: string; difficulty?: string | null; coins: number; place?: LessonPlace;
}): ActivityCard {
  const diff = o.difficulty ? difficultyLabel(o.difficulty).toUpperCase() : "";
  if (o.kind === "arena") {
    return {
      kind: "arena", icon: "💻", title: clean(o.title) || "Coding problem",
      tag: ["CODE ARENA", diff].filter(Boolean).join(" · "), path: arenaPath(o.difficulty), details: [], coins: o.coins,
    };
  }
  return {
    kind: "exercise", icon: "💻", title: clean(o.title) || "Coding exercise",
    tag: ["EXERCISE", diff].filter(Boolean).join(" · "), path: lessonPath(o.place ?? {}), details: [], coins: o.coins,
  };
}

/** A medal (quiz, old coding exercise medal, weekly challenge). */
export function medalCard(o: {
  medal: MedalInfo; rank: number | null; coins: number; problemTitle?: string | null;
  weekKey?: string | null; place?: LessonPlace; details?: ActivityDetail[];
}): ActivityCard {
  const { medal, rank } = o;
  const details = o.details ?? [];
  const isWeekly = medal.key.startsWith("weekly-");
  const isLessonExercise = medal.key.startsWith("exercise-");
  const isQuiz = !isWeekly && !isLessonExercise && !medal.key.startsWith("coding-");
  const rankText = rank ? `RANK #${rank}` : "";
  // Lesson medals (quiz and exercises): Bronze is "top 10", its exact rank is not stored on the badge.
  const lessonRank = medal.key === "pro" || medal.key === "exercise-bronze" ? "TOP 10" : rankText;
  if (isLessonExercise) {
    return {
      kind: "exercise", icon: medal.icon, title: medal.label,
      tag: ["EXERCISES", lessonRank].filter(Boolean).join(" · "), path: lessonPath(o.place ?? {}), details, coins: o.coins,
    };
  }
  if (isWeekly) {
    // Title = the problem; the path already says "🔥 Weekly Challenge › 📅 Week …".
    const problem = clean(o.problemTitle);
    return {
      kind: "weekly", icon: medal.icon, title: problem || medal.label,
      tag: ["WEEKLY", rankText].filter(Boolean).join(" · "), path: weeklyPath(o.weekKey), details, coins: o.coins,
    };
  }
  if (isQuiz) {
    return {
      kind: "quiz", icon: medal.icon, title: medal.label,
      tag: ["QUIZ", lessonRank].filter(Boolean).join(" · "), path: lessonPath(o.place ?? {}), details, coins: o.coins,
    };
  }
  return {
    kind: "exercise", icon: medal.icon, title: clean(o.problemTitle) || medal.label,
    tag: ["EXERCISE", medal.label.toUpperCase(), rankText].filter(Boolean).join(" · "), path: lessonPath(o.place ?? {}), details, coins: o.coins,
  };
}


/**
 * One coin transaction as a card. `reason` is the STORED reason (not the friendly text).
 * Coins are signed: spent coins are negative.
 */
export function coinActivityCard(tx: {
  type: string; coins: number; reason: string | null | undefined; place?: LessonPlace;
}): ActivityCard {
  const reason = String(tx.reason ?? "").trim();
  const place = tx.place ?? {};
  const signed = tx.type === "SPENT" ? -Math.abs(tx.coins) : Math.abs(tx.coins);

  // Coins are only spent in CK Mall. One neutral line for every offer (no shop wording in the apps).
  if (tx.type === "SPENT") {
    return { kind: "mall", icon: "🛍️", title: "Coins used in CK Mall", tag: "CK MALL", path: [], details: [], coins: signed };
  }

  // Code Arena problem or lesson coding exercise (current format).
  if (reason.startsWith(CODING_PREFIX)) {
    const p = parseCodingReason(reason);
    if (p && p.difficulty) return solvedProblemCard({ kind: p.kind, title: p.title, difficulty: p.difficulty, coins: signed, place });
    // Old 7-day streak bonus rows.
    return { kind: "arena", icon: "🔥", title: p?.title || "Coding bonus", tag: "CODE ARENA · BONUS", path: arenaPath(null), details: [], coins: signed };
  }

  const rank = Number(/Rank #(\d+)/.exec(reason)?.[1] ?? 0) || null;
  const parts = reason.split(" — ");
  const lastPart = parts.length > 1 ? parts[parts.length - 1].trim() : "";
  const medalIn = (keys: string[]) => keys.map((k) => (MEDALS as Record<string, MedalInfo>)[k]).find((m) => m && reason.includes(m.label));

  // Weekly coding challenge: "WeeklyCode:2026-W51 — Rank #2 — <medal name> — Weekly Coding Challenge — <problem>"
  // (older rows say Weekly Champion / Finalist / Solver; every row now shows as "🔥 Weekly Challenge").
  if (reason.startsWith("WeeklyCode:")) {
    const weekKey = /^WeeklyCode:(\d{4}-W\d{1,2})\b/.exec(reason)?.[1] ?? null;
    const medal = medalIn(["weekly-champion", "weekly-finalist", "weekly-solver"]) ?? MEDALS["weekly-solver"];
    const problem = lastPart && lastPart !== medal.label && !lastPart.startsWith("Rank #") && lastPart !== "Weekly Coding Challenge" ? lastPart : "";
    return medalCard({ medal, rank, coins: signed, problemTitle: problem, weekKey });
  }

  // Older lesson-exercise medals: "CodingLB:<id> — Rank #1 — Coding Gold — <problem>".
  if (reason.startsWith(LEGACY_EXERCISE_PREFIX)) {
    const medal = medalIn(["coding-gold", "coding-silver", "coding-bronze"]) ?? (rank ? codingMedal(rank) : null);
    const problem = lastPart && !lastPart.startsWith("Rank #") && lastPart !== medal?.label ? lastPart : "";
    if (medal) return medalCard({ medal, rank, coins: signed, problemTitle: problem, place });
    return solvedProblemCard({ kind: "exercise", title: problem, coins: signed, place });
  }

  // Lesson medal rewards: "Quiz Rank #1 - Lesson reward" / "Exercise Rank #1 - Lesson reward".
  if (/^Quiz Rank #\d+/i.test(reason)) {
    return medalCard({ medal: lessonMedal("quiz", rank ?? 10) ?? MEDALS.pro, rank, coins: signed, place });
  }
  if (reason.startsWith(EXERCISE_RANK_REASON)) {
    return medalCard({ medal: lessonMedal("exercise", rank ?? 10) ?? MEDALS["exercise-bronze"], rank, coins: signed, place });
  }

  if (/referr?al|invited/i.test(reason)) {
    return { kind: "referral", icon: "🎁", title: "Referral reward", tag: "REFER & EARN", path: [], details: [], coins: signed };
  }

  // Anything else (coupons, admin rewards…): the reason itself, still with its lesson if it has one.
  return { kind: "reward", icon: "🪙", title: reason || "Coins earned", tag: "REWARD", path: lessonPath(place), details: [], coins: signed };
}
