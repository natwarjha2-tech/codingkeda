/**
 * Coding points and coins: one rule for Code Arena problems and lesson coding exercises.
 * Browser-safe (no server imports), so the server and the website use the same numbers.
 *
 *  - Every student who solves a problem for the first time gets points by difficulty
 *    (easy 2 · medium 4 · hard 8) and coins = points × 2. Once per student per problem.
 *  - No solve-order bonus: the first and the hundredth solver get the same reward.
 *  - The reward is stored as one CoinTransaction:
 *      "Coding:<exerciseId> — <Code Arena|Exercise> — <title> (<difficulty>) +<points>pts"
 *    Older Code Arena rows have no kind part: "Coding:<id> — <title> (<difficulty>) +<points>pts".
 *    Older lesson-exercise rewards were "CodingLB:<id> — Rank #N — …" (still counted, never re-paid).
 */

export const CODING_POINTS = { easy: 2, medium: 4, hard: 8 } as const;
export const COINS_PER_POINT = 2;
export type CodingDifficulty = keyof typeof CODING_POINTS;
export type CodingKind = "arena" | "exercise";

/** The Code Arena problems are the coding exercises of this lesson (see /api/coding-problems). */
export const PRACTICE_LESSON_TITLE = "Coding Practice Problems";

export const CODING_PREFIX = "Coding:";
/** Older lesson-exercise rewards (solve-order medals). Counted for points, never paid again. */
export const LEGACY_EXERCISE_PREFIX = "CodingLB:";

const KIND_LABEL: Record<CodingKind, string> = { arena: "Code Arena", exercise: "Exercise" };

export function normalizeDifficulty(d: string | null | undefined): CodingDifficulty {
  const v = String(d ?? "").trim().toLowerCase();
  return v === "easy" || v === "hard" ? v : "medium"; // the Exercise table's default is "medium"
}

export function pointsFor(d: string | null | undefined): number {
  return CODING_POINTS[normalizeDifficulty(d)];
}

export function coinsFor(d: string | null | undefined): number {
  return pointsFor(d) * COINS_PER_POINT;
}

export function difficultyLabel(d: string | null | undefined): string {
  const v = normalizeDifficulty(d);
  return v.charAt(0).toUpperCase() + v.slice(1);
}

export function codingReason(o: { exerciseId: string; kind: CodingKind; title: string; difficulty: string }): string {
  const diff = normalizeDifficulty(o.difficulty);
  return `${CODING_PREFIX}${o.exerciseId} — ${KIND_LABEL[o.kind]} — ${o.title} (${diff}) +${CODING_POINTS[diff]}pts`;
}

export interface ParsedCodingReason {
  problemId: string;
  kind: CodingKind;
  title: string;
  /** null for the old "7-Day Streak Bonus" rows. */
  difficulty: CodingDifficulty | null;
}

/** Reads a "Coding:…" reason (new and old formats). Null for any other reason. */
export function parseCodingReason(reason: string): ParsedCodingReason | null {
  if (!reason.startsWith(CODING_PREFIX)) return null;
  const parts = reason.slice(CODING_PREFIX.length).split(" — ");
  const problemId = (parts[0] || "").trim();
  let kind: CodingKind = "arena";
  let rest = parts.slice(1);
  if (rest[0] === KIND_LABEL.exercise || rest[0] === KIND_LABEL.arena) {
    kind = rest[0] === KIND_LABEL.exercise ? "exercise" : "arena";
    rest = rest.slice(1);
  }
  const body = rest.join(" — ");
  const m = /^(.*) \(([a-z]+)\) \+\d+pts$/i.exec(body);
  const raw = m ? m[2].toLowerCase() : "";
  const difficulty = raw === "easy" || raw === "medium" || raw === "hard" ? raw : null;
  return { problemId, kind, title: (m ? m[1] : body).trim() || "Coding problem", difficulty };
}

/** The exercise id inside a coding reward reason (new "Coding:" or old "CodingLB:"), else null. */
export function codingProblemId(reason: string): string | null {
  if (reason.startsWith(CODING_PREFIX)) return parseCodingReason(reason)?.problemId || null;
  if (reason.startsWith(LEGACY_EXERCISE_PREFIX)) {
    return reason.slice(LEGACY_EXERCISE_PREFIX.length).split(" — ")[0].trim() || null;
  }
  return null;
}

/** "💻 Code Arena · Two Sum · Easy · +2 points" (readable text for a "Coding:" reason). */
export function friendlyCodingReason(reason: string): string | null {
  const p = parseCodingReason(reason);
  if (!p) return null;
  if (!p.difficulty) return `💻 ${KIND_LABEL[p.kind]} · ${p.title}`;
  return `💻 ${KIND_LABEL[p.kind]} · ${p.title} · ${difficultyLabel(p.difficulty)} · +${CODING_POINTS[p.difficulty]} points`;
}
