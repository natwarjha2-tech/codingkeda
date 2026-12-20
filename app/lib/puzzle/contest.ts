import crypto from "crypto";
import { PUZZLE_QUESTIONS, type PuzzleQuestion } from "./questions";

/**
 * Laptop contest puzzle (/puzzle) — settings and server-side timing.
 *
 * Winner rules (shown on the page and in the Terms):
 *   1. Most correct answers.
 *   2. Tie → least time taken, measured by the SERVER in milliseconds
 *      (from handing out the questions to pressing Submit; registering is not counted).
 *   3. Still tied → those students get one more CodingKida challenge to decide the winner.
 *
 * Every date and text the page shows comes from here (edit here only).
 */
export const PUZZLE_CONTEST = {
  prize: "Laptop",
  questionCount: 5,
  /** Entries accepted from (IST). */
  startsAt: "2026-12-25T00:00:00+05:30",
  /** Entries accepted until (IST). Leaves a week for a tie-break challenge before the announcement. */
  closesAt: "2027-03-24T23:59:59+05:30",
  /** Winner announced on (IST). */
  announceOn: "2027-03-31T00:00:00+05:30",
} as const;

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
export const CONTEST_DATES = {
  start: fmtDate(PUZZLE_CONTEST.startsAt),
  close: fmtDate(PUZZLE_CONTEST.closesAt),
  announce: fmtDate(PUZZLE_CONTEST.announceOn),
};

/** "open" between the start and close dates. PUZZLE_ALWAYS_OPEN=1 (server env) opens it early for testing. */
export function contestState(now = Date.now()): "not_started" | "open" | "closed" {
  if (process.env.PUZZLE_ALWAYS_OPEN === "1") return "open";
  if (now < Date.parse(PUZZLE_CONTEST.startsAt)) return "not_started";
  if (now > Date.parse(PUZZLE_CONTEST.closesAt)) return "closed";
  return "open";
}

/** Home page banner: shown until a week after the result is announced. */
export function showContestBanner(now = Date.now()): boolean {
  if (process.env.PUZZLE_ALWAYS_OPEN === "1") return true;
  return now <= Date.parse(PUZZLE_CONTEST.announceOn) + 7 * 24 * 60 * 60 * 1000;
}

// ── Signed tokens (no database row until a registered student submits) ─────────────
// start  token: which questions (and option order) were handed out, and when (ms).
// finish token: the same + the answers and the moment Submit was pressed (ms).
// Signed with the server secret, so the time and answers can't be changed in the browser.

const START_TTL_MS = 2 * 60 * 60 * 1000;      // must press Submit within 2 hours of starting
const FINISH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // then has 7 days to register / log in and submit

type QItem = [id: string, order: string]; // order: original option index for each shown position, e.g. "2031"
type StartPayload = { v: 1; k: "start"; s: number; q: QItem[]; n: string };
type FinishPayload = { v: 1; k: "finish"; s: number; f: number; q: QItem[]; a: number[]; n: string };

const secret = () => {
  const s = process.env.JWT_SECRET;
  if (!s) throw new Error("JWT_SECRET is not set");
  return s;
};
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
const sign = (body: string) => crypto.createHmac("sha256", secret()).update(`ck-puzzle-v1.${body}`).digest("base64url");

function seal(payload: StartPayload | FinishPayload): string {
  const body = b64(JSON.stringify(payload));
  return `${body}.${sign(body)}`;
}
function open<T extends StartPayload | FinishPayload>(token: unknown, kind: T["k"]): T | null {
  if (typeof token !== "string" || token.length > 4000) return null;
  const [body, mac] = token.split(".");
  if (!body || !mac) return null;
  const want = Buffer.from(sign(body));
  const got = Buffer.from(mac);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    return p && p.v === 1 && p.k === kind ? (p as T) : null;
  } catch { return null; }
}

const byId = new Map(PUZZLE_QUESTIONS.map((q) => [q.id, q]));
const randomInt = (n: number) => crypto.randomInt(n);
function shuffled<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Hand out a fresh random set: questions WITHOUT answers + a signed start token. */
export function startPuzzle() {
  const picked = shuffled(PUZZLE_QUESTIONS).slice(0, PUZZLE_CONTEST.questionCount);
  const items: QItem[] = picked.map((q) => [q.id, shuffled([0, 1, 2, 3]).join("")]);
  const token = seal({ v: 1, k: "start", s: Date.now(), q: items, n: crypto.randomBytes(6).toString("hex") });
  const questions = items.map(([id, order]) => {
    const q = byId.get(id) as PuzzleQuestion;
    return { id, q: q.q, options: order.split("").map((i) => q.options[Number(i)]) };
  });
  return { token, questions };
}

/**
 * Submit pressed: lock the answers and the time (server clock). Does NOT reveal the score,
 * so nobody can find the right answers by submitting again and again without an account.
 */
export function finishPuzzle(startToken: unknown, answers: unknown): { token: string; timeTakenMs: number } | { error: string } {
  const p = open<StartPayload>(startToken, "start");
  if (!p) return { error: "This puzzle has expired. Please start again." };
  const now = Date.now();
  if (now - p.s > START_TTL_MS) return { error: "Time is up for this puzzle (2 hours). Please start again." };
  if (!Array.isArray(answers) || answers.length !== p.q.length) return { error: "Please answer every question." };
  const a = answers.map((x) => (Number.isInteger(x) && x >= 0 && x <= 3 ? (x as number) : -1));
  if (a.some((x) => x < 0)) return { error: "Please answer every question." };
  const token = seal({ v: 1, k: "finish", s: p.s, f: now, q: p.q, a, n: p.n });
  return { token, timeTakenMs: now - p.s };
}

/** Mark a finish token (registered student submitting). */
export function scoreFinished(finishToken: unknown):
  | { score: number; total: number; timeTakenMs: number; finishedAt: number; questionIds: string; answers: string }
  | { error: string } {
  const p = open<FinishPayload>(finishToken, "finish");
  if (!p) return { error: "We couldn't read your answers. Please play the puzzle again." };
  if (Date.now() - p.f > FINISH_TTL_MS) return { error: "These answers have expired. Please play the puzzle again." };
  let score = 0;
  const original: number[] = [];
  p.q.forEach(([id, order], i) => {
    const q = byId.get(id);
    const picked = Number(order[p.a[i]]); // shown position → original option index
    original.push(picked);
    if (q && picked === q.answer) score++;
  });
  return {
    score, total: p.q.length, timeTakenMs: Math.max(0, p.f - p.s), finishedAt: p.f,
    questionIds: p.q.map(([id]) => id).join(","), answers: original.join(","),
  };
}
