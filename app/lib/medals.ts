/**
 * Medal names and rewards for quizzes, coding exercises and the weekly
 * challenge. Browser-safe (no server imports).
 *
 * Quiz badges keep their stored keys ("super-master", "master", "pro") so every
 * badge students already have shows the new name automatically.
 */

import { friendlyCodingReason } from "./coding-rewards";

export type QuizBadgeKey = "super-master" | "master" | "pro";
export type CodingMedalKey = "coding-gold" | "coding-silver" | "coding-bronze";
export type WeeklyMedalKey = "weekly-champion" | "weekly-finalist" | "weekly-solver";
/** Lesson exercise medals: best cumulative score over all exercises of a lesson (stored on Achievement). */
export type ExerciseMedalKey = "exercise-gold" | "exercise-silver" | "exercise-bronze";
export type MedalKey = QuizBadgeKey | CodingMedalKey | WeeklyMedalKey | ExerciseMedalKey;

export interface MedalInfo { key: MedalKey; label: string; icon: string; coins: number; meaning: string }

/** The one name and icon of every weekly challenge reward (rank is shown separately). */
export const WEEKLY_LABEL = "Weekly Challenge";
export const WEEKLY_ICON = "🔥";

export const MEDALS: Record<MedalKey, MedalInfo> = {
  "super-master": { key: "super-master", label: "Quiz Gold", icon: "🥇", coins: 10, meaning: "Top score in this lesson's quiz" },
  master: { key: "master", label: "Quiz Silver", icon: "🥈", coins: 7, meaning: "Second best score in this lesson's quiz" },
  pro: { key: "pro", label: "Quiz Bronze", icon: "🥉", coins: 5, meaning: "Top 10 in this lesson's quiz" },
  "coding-gold": { key: "coding-gold", label: "Coding Gold", icon: "🥇", coins: 10, meaning: "First to solve this exercise" },
  "coding-silver": { key: "coding-silver", label: "Coding Silver", icon: "🥈", coins: 7, meaning: "Second to solve this exercise" },
  "coding-bronze": { key: "coding-bronze", label: "Coding Bronze", icon: "🥉", coins: 5, meaning: "Among the first 10 to solve this exercise" },
  // Weekly challenge: ONE name for everyone (no Champion / Finalist / Solver — the rank says it).
  // The keys stay (older rows), and only the coins still differ by solve order.
  "weekly-champion": { key: "weekly-champion", label: WEEKLY_LABEL, icon: WEEKLY_ICON, coins: 15, meaning: "First to solve this week's challenge" },
  "weekly-finalist": { key: "weekly-finalist", label: WEEKLY_LABEL, icon: WEEKLY_ICON, coins: 10, meaning: "2nd or 3rd to solve this week's challenge" },
  "weekly-solver": { key: "weekly-solver", label: WEEKLY_LABEL, icon: WEEKLY_ICON, coins: 5, meaning: "Solved this week's challenge" },
  "exercise-gold": { key: "exercise-gold", label: "Exercise Gold", icon: "🥇", coins: 10, meaning: "Top score in this lesson's exercises" },
  "exercise-silver": { key: "exercise-silver", label: "Exercise Silver", icon: "🥈", coins: 7, meaning: "Second best score in this lesson's exercises" },
  "exercise-bronze": { key: "exercise-bronze", label: "Exercise Bronze", icon: "🥉", coins: 5, meaning: "Top 10 in this lesson's exercises" },
};

/** Coin reasons of the one-time lesson medal rewards: "<prefix><rank> - Lesson reward". */
export const QUIZ_RANK_REASON = "Quiz Rank #";
export const EXERCISE_RANK_REASON = "Exercise Rank #";
export const lessonRewardReason = (area: "quiz" | "exercise", rank: number) =>
  `${area === "quiz" ? QUIZ_RANK_REASON : EXERCISE_RANK_REASON}${rank} - Lesson reward`;

/** Lesson medal by rank, same steps for the quiz and the exercises: #1 Gold · #2 Silver · #3–10 Bronze. */
export function lessonMedal(area: "quiz" | "exercise", rank: number): MedalInfo | null {
  const keys: [MedalKey, MedalKey, MedalKey] = area === "quiz"
    ? ["super-master", "master", "pro"]
    : ["exercise-gold", "exercise-silver", "exercise-bronze"];
  if (rank === 1) return MEDALS[keys[0]];
  if (rank === 2) return MEDALS[keys[1]];
  if (rank >= 3 && rank <= 10) return MEDALS[keys[2]];
  return null;
}

/** Emoji of any stored badge type (🏅 for unknown ones). */
export function medalIcon(badgeType: string): string {
  return (MEDALS as Record<string, MedalInfo>)[badgeType]?.icon ?? "🏅";
}

/** Coding exercise medal by solve order (1 = first). Null after rank 10. */
export function codingMedal(rank: number): MedalInfo | null {
  if (rank === 1) return MEDALS["coding-gold"];
  if (rank === 2) return MEDALS["coding-silver"];
  if (rank >= 3 && rank <= 10) return MEDALS["coding-bronze"];
  return null;
}

/** Weekly challenge medal by solve order. Everyone who solves it gets one. */
export function weeklyMedal(rank: number): MedalInfo {
  if (rank === 1) return MEDALS["weekly-champion"];
  if (rank <= 3) return MEDALS["weekly-finalist"];
  return MEDALS["weekly-solver"];
}

/**
 * Turns a stored coin reason into text a student can read.
 * "CodingLB:<id> — Rank #1 — Coding Gold — Two Sum" → "🥇 Coding Gold · Rank #1 · Two Sum".
 * "Coding:<id> — Code Arena — Two Sum (easy) +2pts" → "💻 Code Arena · Two Sum · Easy · +2 points".
 * Other reasons (quiz, referral, coupon...) are returned unchanged.
 */
export function friendlyCoinReason(reason: string): string {
  const isLb = reason.startsWith("CodingLB:");
  const isWeekly = reason.startsWith("WeeklyCode:");
  if (isLb || isWeekly) {
    const parts = reason.split(" — ");
    const rank = Number(/Rank #(\d+)/.exec(reason)?.[1] ?? 0);
    const found = Object.values(MEDALS).find((m) => reason.includes(m.label));
    const medal = found ?? (isWeekly ? MEDALS["weekly-solver"] : rank ? codingMedal(rank) : null);
    const last = parts.length > 1 ? parts[parts.length - 1] : "";
    const title = last.startsWith("Rank #") || (medal && last === medal.label) ? "" : last;
    const head = medal ? `${medal.icon} ${medal.label}` : isWeekly ? "Weekly Challenge" : "Coding Exercise";
    return [head, rank ? `Rank #${rank}` : "", title].filter(Boolean).join(" · ");
  }
  return friendlyCodingReason(reason) ?? reason;
}

export function medalLabel(key: string): string {
  return (MEDALS as Record<string, MedalInfo>)[key]?.label ?? key;
}
