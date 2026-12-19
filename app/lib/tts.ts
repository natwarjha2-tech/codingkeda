/**
 * Codo text-to-speech: ElevenLabs (cloned Codo voice) first, Google Cloud TTS
 * as fallback. Shared by /api/tts, /api/lesson-help and /api/codo-scripts.
 * Lives outside app/api so route files only export HTTP handlers (Next.js
 * rejects other exports from route.ts at build time).
 */
import { logger } from "@/app/lib/logger";
import { speakOptionLetters, tagVoice, applyQuizFixes, quizFixTag } from "@/app/lib/speech-text";

const GOOGLE_TTS_API_KEY = process.env.GOOGLE_TTS_API_KEY || "";

// ElevenLabs (Codo's cloned voice). When these are set, we synthesize with the
// cloned Codo voice and only fall back to Google TTS if ElevenLabs fails. The
// voice is the SAME for every student and the audio is cached (in-memory here +
// in the lesson-help DB cache), so each unique line is generated at most once â€”
// keeping ElevenLabs character usage (and cost) low.
const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY || "";
const ELEVENLABS_VOICE_ID = process.env.ELEVENLABS_VOICE_ID || "";
// Multilingual model so Hinglish (Hindi + English mixed) is pronounced well.
const ELEVENLABS_MODEL = process.env.ELEVENLABS_MODEL || "eleven_multilingual_v2";

export function isElevenLabsConfigured(): boolean {
  return !!(ELEVENLABS_API_KEY && ELEVENLABS_VOICE_ID);
}

// Male Neural2 voices. Devanagari text -> Hindi voice; else Indian-English.
const HINDI_VOICE = { languageCode: "hi-IN", name: "hi-IN-Neural2-B" };
const ENGLISH_VOICE = { languageCode: "en-IN", name: "en-IN-Neural2-B" };

// Simple in-memory LRU-ish cache (process-lifetime). Keeps generated audio so
// identical text isn't re-synthesized. Bounded to avoid unbounded memory use.
const CACHE = new Map<string, string>(); // key -> base64 audio
const CACHE_MAX = 500;

function pickVoice(text: string) {
  // If the text contains Devanagari characters, use the Hindi voice.
  return /[\u0900-\u097F]/.test(text) ? HINDI_VOICE : ENGLISH_VOICE;
}

// Escape the five XML special chars so user/AI text is safe inside SSML.
// NOTE: run cleanForSpeech() BEFORE this â€” cleanForSpeech turns & < > into
// words ("and"/"less than"/...), so by the time text reaches here those chars
// are already gone; this just guards any residual.
function escapeXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * Normalize AI/markdown text into clean, natural speech text â€” IDENTICAL to the
 * desktop/mobile client's _plainForSpeech so the audio we synthesize (and store
 * in the help cache) never reads emoji names ("star", "à¤šà¤®à¤•à¤¤à¤¾ à¤¸à¤¿à¤¤à¤¾à¤°à¤¾") or symbol
 * noise, and speaks math operators as words. Keeping this on the SERVER means
 * the cached audio served to later students matches what the first student
 * heard â€” the fix for "next user hears the emoji name".
 */
function cleanForSpeech(text: string): string {
  // "option A" â†’ "option à¤" so A is said as a letter (not the word "a").
  return speakOptionLetters(String(text || ""))
    .replace(/```[\s\S]*?```/g, " . Here is a code example on screen. ") // code blocks
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    // Emoticons like :) :-) :( â€” remove BEFORE other symbol handling so the
    // ":" / ")" don't get read as noise.
    .replace(/[:;]-?[)(DP]/g, " ")
    .replace(/[_#>`]/g, "")
    // Strip emoji & pictographs so TTS never reads "star"/"rocket"/"à¤šà¤®à¤•à¤¤à¤¾ à¤¸à¤¿à¤¤à¤¾à¤°à¤¾".
    .replace(/\p{Extended_Pictographic}/gu, "")
    .replace(/[\u2600-\u27BF\u2B00-\u2BFF\u2190-\u21FF\uFE0F\u200D\u20E3]/g, "")
    .replace(/[\u{1F000}-\u{1FAFF}]/gu, "")
    // Function calls like printf(), main() â†’ say the name + "function" and DROP
    // the empty parentheses so TTS doesn't choke on "( )". Do this BEFORE the
    // generic bracket strip below.
    .replace(/([A-Za-z_]\w*)\s*\(\s*\)/g, "$1 function")
    // MATH operators â†’ words. IMPORTANT: only turn "-" into "minus" when it sits
    // between NUMBERS (a real subtraction like "5-3"), NOT between words â€” so
    // "ready-made" and "built-in" keep their hyphen (read as one word), not
    // "ready minus made".
    .replace(/(\d)\s*-\s*(\d)/g, "$1 minus $2")
    // Any remaining hyphen between word characters â†’ just a space so compound
    // words read naturally ("ready-made" â†’ "ready made", not "ready minus made").
    .replace(/(\w)-(\w)/g, "$1 $2")
    .replace(/(\d)\s*\+\s*(\d)/g, "$1 plus $2") // "+" as plus only between numbers
    .replace(/\+/g, " plus ")                    // stray + â†’ plus
    .replace(/(\d)\s*\*\s*(\d)/g, "$1 times $2") // "*" as times only between numbers
    .replace(/Ã·/g, " divided by ")
    .replace(/=/g, " equals ")
    .replace(/%/g, " percent ")
    .replace(/&&/g, " and ")
    .replace(/\|\|/g, " or ")
    .replace(/&/g, " and ")
    .replace(/</g, " less than ")
    .replace(/>/g, " greater than ")
    // Remove noisy brackets/slashes; keep sentence punctuation (. , ? !).
    .replace(/[()[\]{}|/\\~^*]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Synthesize `text` with ElevenLabs using Codo's cloned voice. Returns a base64
 * MP3 (to match the Google path, so clients play it identically) or null on any
 * failure â€” the caller then falls back to Google TTS. Uses the multilingual
 * model so Hinglish is pronounced naturally.
 */
async function synthesizeElevenLabs(input: string): Promise<string | null> {
  if (!isElevenLabsConfigured()) return null;
  try {
    const res = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${ELEVENLABS_VOICE_ID}?output_format=mp3_44100_128`,
      {
        method: "POST",
        headers: {
          "xi-api-key": ELEVENLABS_API_KEY,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: input,
          model_id: ELEVENLABS_MODEL,
          // Lively but consistent â€” tuned for a friendly kid mascot. Adjust via
          // env if needed later.
          voice_settings: {
            stability: 0.4,
            similarity_boost: 0.85,
            style: 0.3,
            use_speaker_boost: true,
          },
        }),
      }
    );
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      logger.warn("tts", "elevenlabs_failed", { status: res.status, detail: detail.slice(0, 200) });
      return null;
    }
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length) return null;
    return buf.toString("base64");
  } catch (e) {
    logger.warn("tts", "elevenlabs_network", { error: (e as Error)?.message });
    return null;
  }
}

/**
 * Synthesize speech for `text` and return { audio(base64 mp3), voice }.
 * Shared by this route AND the lesson-help route (which pre-generates and
 * stores audio in the DB cache). Uses the in-memory cache so identical text
 * isn't re-synthesized within a server session.
 *
 * Voice priority: ElevenLabs (Codo's cloned voice) when configured, else
 * Google TTS. On ElevenLabs failure we fall back to Google so Codo never goes
 * silent. Returns null only when NEITHER is available â€” callers then let the
 * client fall back to the browser voice.
 */
export async function synthesizeSpeech(
  text: string,
  opts?: { quizId?: string }
): Promise<{ audio: string; voice: string } | null> {
  if (!GOOGLE_TTS_API_KEY && !isElevenLabsConfigured()) return null;

  // Normalize FIRST so emoji/symbols never reach the voice and the stored audio
  // matches what every student should hear. A quiz's pronunciation fixes run
  // first, on the text as written (so "*p" can still be matched).
  const clean = cleanForSpeech(applyQuizFixes(text, opts?.quizId));
  if (!clean) return null;
  // Audio made with a quiz's fixes carries their fingerprint, so lesson-help can
  // tell when the fixes changed and re-make just that quiz's audio.
  const fx = quizFixTag(opts?.quizId);
  const tag = (v: string) => tagVoice(fx ? `${v}|${fx}` : v);

  // â”€â”€ Try ElevenLabs (Codo's cloned voice) first â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
  if (isElevenLabsConfigured()) {
    const elInput = clean.length > 4500 ? clean.slice(0, 4500) : clean;
    const elCacheKey = `el:${ELEVENLABS_VOICE_ID}:${elInput}`;
    const elCached = CACHE.get(elCacheKey);
    if (elCached) return { audio: elCached, voice: tag("elevenlabs:codo") };
    const elAudio = await synthesizeElevenLabs(elInput);
    if (elAudio) {
      if (CACHE.size >= CACHE_MAX) {
        const firstKey = CACHE.keys().next().value;
        if (firstKey) CACHE.delete(firstKey);
      }
      CACHE.set(elCacheKey, elAudio);
      return { audio: elAudio, voice: tag("elevenlabs:codo") };
    }
    // ElevenLabs failed â€” fall through to Google (if configured).
    if (!GOOGLE_TTS_API_KEY) return null;
  }

  // Google TTS has a 5000-byte input limit; trim very long answers.
  const input = clean.length > 4500 ? clean.slice(0, 4500) : clean;
  const voice = pickVoice(input);

  const cacheKey = `${voice.name}:${input}`;
  const cached = CACHE.get(cacheKey);
  if (cached) return { audio: cached, voice: tag(voice.name) };

  // Lively <prosody> so Codo sounds energetic for kids (brighter + a touch
  // faster). XML-escape the text so stray &, <, > don't break the markup.
  const ssml = `<speak><prosody pitch="+3st" rate="108%">${escapeXml(input)}</prosody></speak>`;

  let res: Response;
  try {
    res = await fetch(
      `https://texttospeech.googleapis.com/v1/text:synthesize?key=${GOOGLE_TTS_API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          input: { ssml },
          voice: { languageCode: voice.languageCode, name: voice.name },
          audioConfig: {
            audioEncoding: "MP3",
            speakingRate: 1.04,
            pitch: 2.0,
          },
        }),
      }
    );
  } catch (e) {
    logger.warn("tts", "google_tts_network", { error: (e as Error)?.message });
    return null;
  }

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    logger.warn("tts", "google_tts_failed", { status: res.status, detail: detail.slice(0, 200) });
    return null;
  }

  const data = await res.json();
  const audioContent: string | undefined = data?.audioContent;
  if (!audioContent) return null;

  // Store in the bounded cache (evict oldest if full).
  if (CACHE.size >= CACHE_MAX) {
    const firstKey = CACHE.keys().next().value;
    if (firstKey) CACHE.delete(firstKey);
  }
  CACHE.set(cacheKey, audioContent);

  return { audio: audioContent, voice: tag(voice.name) };
}

/** True when at least one voice provider is configured. */
export function isTtsConfigured(): boolean {
  return !!GOOGLE_TTS_API_KEY || isElevenLabsConfigured();
}
