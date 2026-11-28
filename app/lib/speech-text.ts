/**
 * Small text fixes applied before Codo's voice (ElevenLabs / Google TTS) reads
 * a line. Kept separate so the TTS route and the help cache share one version.
 */

/**
 * Bump when a fix below changes how stored audio should sound. Audio saved with
 * an older version is re-generated the next time it's needed (see lesson-help).
 */
export const SPEECH_VERSION = "sv2";

/** Voice name stored with the audio, tagged with the speech version. */
export const tagVoice = (voice: string) => `${voice}|${SPEECH_VERSION}`;
export const isCurrentVoice = (voice: string | null | undefined) => !!voice && voice.endsWith(`|${SPEECH_VERSION}`);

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
