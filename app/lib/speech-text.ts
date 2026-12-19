/**
 * Small text fixes applied before Codo's voice (ElevenLabs / Google TTS) reads
 * a line. Kept separate so the TTS route and the help cache share one version.
 */
import { createHash } from "crypto";
import * as fs from "fs";
import * as path from "path";

/**
 * Bump when a fix below changes how stored audio should sound. Audio saved with
 * an older version is re-generated the next time it's needed (see lesson-help).
 */
export const SPEECH_VERSION = "sv2";

/** Voice name stored with the audio, tagged with the speech version. */
export const tagVoice = (voice: string) => `${voice}|${SPEECH_VERSION}`;
export const isCurrentVoice = (voice: string | null | undefined) => !!voice && voice.endsWith(`|${SPEECH_VERSION}`);

// ── Per-quiz pronunciation fixes ──────────────────────────────────────────────
// Sometimes Codo says a word or symbol wrongly in one quiz's answer. Edit
// scripts/pronunciation-fixes.json ON THE SERVER (it is gitignored), e.g.
//   { "fixes": { "<quizId>": { "*p": "star p", "SQL": "sequel" } } }
// "from" is matched exactly (case-sensitive) against the answer text as it is
// written, before symbols are cleaned. No restart needed: the file is re-read
// when it changes, and that quiz's stored audio is re-made once on next use.
const FIXES_FILE = path.resolve(process.cwd(), "scripts", "pronunciation-fixes.json");
type QuizFixes = Record<string, Record<string, string>>;
let fixesCache: { mtimeMs: number; data: QuizFixes } | null = null;

function loadAllQuizFixes(): QuizFixes {
  let mtimeMs: number;
  try {
    mtimeMs = fs.statSync(FIXES_FILE).mtimeMs;
  } catch {
    return {}; // no file → no fixes
  }
  if (fixesCache && fixesCache.mtimeMs === mtimeMs) return fixesCache.data;
  try {
    const raw = JSON.parse(fs.readFileSync(FIXES_FILE, "utf8"))?.fixes;
    const data: QuizFixes = {};
    if (raw && typeof raw === "object") {
      for (const [quizId, map] of Object.entries(raw as Record<string, unknown>)) {
        if (!map || typeof map !== "object" || Array.isArray(map)) continue;
        const clean: Record<string, string> = {};
        for (const [from, to] of Object.entries(map as Record<string, unknown>)) {
          if (from && typeof to === "string") clean[from] = to;
        }
        if (Object.keys(clean).length) data[quizId] = clean;
      }
    }
    fixesCache = { mtimeMs, data };
    return data;
  } catch {
    // Broken JSON (e.g. half-saved edit): keep the last good fixes rather than
    // dropping them, so stored audio isn't re-made without the fixes.
    return fixesCache?.data ?? {};
  }
}

function quizFixes(quizId?: string): Record<string, string> {
  return quizId ? loadAllQuizFixes()[quizId] ?? {} : {};
}

/** Apply the fixes for this quiz to the raw answer text (before cleaning). */
export function applyQuizFixes(text: string, quizId?: string): string {
  let result = text;
  for (const [from, to] of Object.entries(quizFixes(quizId))) {
    result = result.split(from).join(to);
  }
  return result;
}

/** Short fingerprint of this quiz's fixes ("" when it has none). */
export function quizFixTag(quizId?: string): string {
  const fixes = quizFixes(quizId);
  if (!Object.keys(fixes).length) return "";
  return "fx" + createHash("sha1").update(JSON.stringify(fixes)).digest("hex").slice(0, 10);
}

/**
 * True when stored audio was made with this quiz's CURRENT fixes. Audio for a
 * quiz with no fixes (and never had any) always matches, so nothing changes
 * for quizzes without an entry in the file.
 */
export function matchesQuizFixes(voice: string | null | undefined, quizId?: string): boolean {
  const tag = quizFixTag(quizId);
  const v = voice || "";
  return tag ? v.includes(`|${tag}|`) : !v.includes("|fx");
}
// The letter "A" on its own is read as the English word "a" ("uh"), so
// "option A" sounded like "option uh". B, C, D are already read as letters.
// "ए" is how the letter A is said in Hindi/Hinglish ("ay"); both voices say it right.
// Only a CAPITAL "A" right after option/answer words, so "the answer a student
// gives" is left alone.
const A_AFTER_WORD = /(\b(?:[Oo]ptions?|OPTION|[Aa]nswer|ANSWER|[Cc]hoice)\b|ऑप्शन|विकल्प|उत्तर|जवाब)(\s*(?:no\.?|number|:|-)?\s*)A(?![A-Za-z0-9])/g;
const A_AS_LABEL = /(^|[\s(\[])A(\s*[).:\]])/g; // "A)", "(A)", "A." at the start of an option

/** True when the text has an option letter A that older audio said wrongly. */
export function hasOptionA(text: string): boolean {
  A_AFTER_WORD.lastIndex = 0;
  A_AS_LABEL.lastIndex = 0;
  return A_AFTER_WORD.test(text) || A_AS_LABEL.test(text);
}

/** Make option letters easy for the voice: "option A" → "option ए". */
export function speakOptionLetters(text: string): string {
  return String(text || "")
    .replace(A_AFTER_WORD, (_m, word: string, gap: string) => `${word}${gap}ए`)
    .replace(A_AS_LABEL, (_m, pre: string, post: string) => `${pre}ए${post}`);
}
