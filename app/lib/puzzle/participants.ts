import { prisma } from "@/app/lib/prisma";
import { contestState, pastCloseDate } from "./config";

/**
 * How many students have taken part in the puzzle competition: registered students who
 * finished Level 1 + Level 2 and submitted (one PuzzleEntry per account).
 *
 * Cached in memory for a few minutes so busy pages don't query (and wake) the database
 * on every visit.
 */
const TTL_MS = 3 * 60 * 1000;
const g = globalThis as unknown as { __ckPuzzleParticipants?: { n: number; at: number } };

export async function getParticipantCount(): Promise<number | null> {
  const c = g.__ckPuzzleParticipants;
  if (c && Date.now() - c.at < TTL_MS) return c.n;
  try {
    const n = await prisma.puzzleEntry.count();
    g.__ckPuzzleParticipants = { n, at: Date.now() };
    return n;
  } catch {
    return c?.n ?? null; // database unreachable: last known count, or unknown
  }
}

/** A new entry was saved: keep the cached count up to date without a query. */
export function noteNewParticipant() {
  if (g.__ckPuzzleParticipants) g.__ckPuzzleParticipants.n += 1;
}

/**
 * Contest state including the minimum-participants rule. Before the close date the count
 * doesn't matter, so the database is only asked after the close date.
 */
export async function currentContestState(now = Date.now()) {
  const participants = pastCloseDate(now) ? await getParticipantCount() : null;
  return contestState(now, participants);
}
