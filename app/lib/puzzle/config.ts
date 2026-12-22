/**
 * Puzzle competition (/puzzle) — settings, dates and open/closed state.
 * No secrets and no answers here, so this file is safe to use in browser components too
 * (the questions, answers and token signing stay in contest.ts, server only).
 *
 * Rank rules (shown on the page and in the Terms):
 *   1. Most correct answers.
 *   2. Tie → least time taken, measured by the SERVER in milliseconds
 *      (from handing out the questions to pressing Submit; registering is not counted).
 *   3. Still tied → those students get one more CodingKida challenge to decide the rank.
 *
 * Every date and text the page shows comes from here (edit here only).
 */
export const PUZZLE_CONTEST = {
  /** Reward for the 1st rank. */
  prize: "Laptop",
  /** Ranks 1..rewardedRanks get a reward (2nd–10th: reward revealed at the result). */
  rewardedRanks: 10,
  /**
   * Rewards are given only once this many students have taken part (a submitted Level 2 entry).
   * Not reached by closesAt → the competition stays open until it is reached.
   */
  minParticipants: 10000,
  questionCount: 5,
  /** Level 1 warm-up puzzles (same for everyone, not scored) — keep in step with app/puzzle/Level1.tsx. */
  warmupCount: 4,
  /** Entries accepted from (IST). Opened early on 22 Dec 2026 (was 25 Dec) so it can be tested and played now. */
  startsAt: "2026-12-22T00:00:00+05:30",
  /** Entries accepted until (IST), if minParticipants is reached by then. Leaves a week for a tie-break challenge. */
  closesAt: "2027-03-24T23:59:59+05:30",
  /** Results announced on (IST), if minParticipants is reached by closesAt. */
  announceOn: "2027-03-31T00:00:00+05:30",
} as const;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
export const CONTEST_DATES = {
  start: fmtDate(PUZZLE_CONTEST.startsAt),
  close: fmtDate(PUZZLE_CONTEST.closesAt),
  announce: fmtDate(PUZZLE_CONTEST.announceOn),
};

/** true once the close date has passed (participant count decides whether it really closes). */
export const pastCloseDate = (now = Date.now()) => now > Date.parse(PUZZLE_CONTEST.closesAt);

export type ContestState = "not_started" | "open" | "closed";

/**
 * "open" from the start date. After the close date it closes only once minParticipants have
 * taken part; until then it stays open (participants unknown → stays open).
 * PUZZLE_ALWAYS_OPEN=1 (server env) opens it early for testing.
 */
export function contestState(now = Date.now(), participants: number | null = null): ContestState {
  if (process.env.PUZZLE_ALWAYS_OPEN === "1") return "open";
  if (now < Date.parse(PUZZLE_CONTEST.startsAt)) return "not_started";
  if (pastCloseDate(now) && participants !== null && participants >= PUZZLE_CONTEST.minParticipants) return "closed";
  return "open";
}

/** Home page banner: shown while open, then until a week after the results date. */
export function showContestBanner(now = Date.now(), state: ContestState = "open"): boolean {
  if (process.env.PUZZLE_ALWAYS_OPEN === "1") return true;
  if (state === "open" || state === "not_started") return true;
  return now <= Date.parse(PUZZLE_CONTEST.announceOn) + 7 * 24 * 60 * 60 * 1000;
}
