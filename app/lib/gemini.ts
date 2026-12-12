/**
 * Centralized Gemini AI Client
 * 
 * Provides a single function to call Gemini API with:
 * - Model fallback chain (2.5-flash → 2.0-flash → 2.0-flash-lite)
 * - Rate limit retry (429 → backoff)
 * - JSON response parsing (strips markdown code blocks)
 * - Configurable temperature & token limits
 * 
 * Usage:
 *   import { callGemini, callGeminiJSON } from "@/app/lib/gemini";
 *   const text = await callGemini("Your prompt here");
 *   const data = await callGeminiJSON<MyType>("Generate JSON...", { temperature: 0.3 });
 */

const GEMINI_API_KEY = process.env.GEMINI_API_KEY || "";

const MODEL_CHAIN = [
  // Best first, then DIFFERENT models as fallbacks (all listed as available for
  // this key via ListModels). gemini-flash-latest is only an alias of the newest
  // Flash, so it is last: it would be overloaded at the same time as 3.8.
  "gemini-3.8-flash",      // newest, best Flash
  "gemini-3.6-flash",      // previous Flash — used when 3.8 is busy
  "gemini-3.5-flash-lite", // fastest, cheapest — last real fallback
  "gemini-flash-latest",
];

export type ThinkingLevel = "low" | "medium" | "high";

export interface GeminiConfig {
  temperature?: number;
  maxOutputTokens?: number;
  maxRetries?: number;
  responseMimeType?: string;
  /**
   * How long the model "thinks" before answering. Gemini 3.x Flash defaults to
   * "medium", which is slower AND billed (thinking tokens count as output).
   * "low" = quick answers for students; use "medium" for one-time admin
   * generation (solutions, quizzes) where quality matters more than speed.
   */
  thinkingLevel?: ThinkingLevel;
  /** Give up on one request after this many ms (student chat). Unset = no limit. */
  timeoutMs?: number;
  /**
   * Opt-in TOTAL time budget (ms) across every model + retry (answer grading).
   * When it runs out, the in-flight request is aborted and the call ends with
   * failure "timeout". Unset = no total limit (behaviour of every other caller
   * is unchanged; `timeoutMs` above still limits each single request).
   */
  totalTimeoutMs?: number;
}

const DEFAULT_CONFIG: GeminiConfig = {
  temperature: 0.4,
  maxOutputTokens: 4096,
  maxRetries: 2,
  thinkingLevel: "low",
};

function buildGenerationConfig(opts: GeminiConfig, withThinking: boolean): Record<string, unknown> {
  const g: Record<string, unknown> = { temperature: opts.temperature, maxOutputTokens: opts.maxOutputTokens };
  if (opts.responseMimeType) g.responseMimeType = opts.responseMimeType;
  if (withThinking && opts.thinkingLevel) g.thinkingConfig = { thinkingLevel: opts.thinkingLevel };
  return g;
}

/**
 * Why Gemini gave no answer (worst cause across all models wins):
 *  - "config":  our API key is missing / invalid / not allowed (our problem)
 *  - "quota":   our Gemini quota or credit is used up (our problem)
 *  - "busy":    rate limited or Google overloaded (try again soon)
 *  - "timeout": Gemini took too long
 *  - "network": couldn't reach Gemini
 *  - "blocked": Gemini answered, but with no text (e.g. safety filter)
 */
export type GeminiFailure = "config" | "quota" | "busy" | "timeout" | "network" | "blocked";
const FAILURE_RANK: Record<GeminiFailure, number> = { config: 6, quota: 5, busy: 4, timeout: 3, network: 2, blocked: 1 };
const worse = (a: GeminiFailure | null, b: GeminiFailure): GeminiFailure =>
  !a || FAILURE_RANK[b] > FAILURE_RANK[a] ? b : a;

/** Map a failed Gemini HTTP answer to a cause (reads Google's error text). */
async function classifyHttpFailure(res: Response): Promise<GeminiFailure> {
  const body = await res.text().catch(() => "");
  const quotaWords = /quota|billing|credit|plan|exceeded your current/i;
  if (res.status === 401 || res.status === 403) return "config";
  if (res.status === 400 && /api key|api_key_invalid|permission/i.test(body)) return "config";
  if (res.status === 402) return "quota";
  if (res.status === 429) return quotaWords.test(body) && /day|daily|billing|credit|plan/i.test(body) ? "quota" : "busy";
  return "busy"; // 5xx, 404 model gone, other 4xx: treat as "try again"
}

/**
 * Call Gemini and return the text, or "" plus WHY it failed. Same retries and
 * model fallback as callGemini. Never throws.
 */
export async function callGeminiDetailed(
  prompt: string,
  config: GeminiConfig = {}
): Promise<{ text: string; failure: GeminiFailure | null }> {
  if (!GEMINI_API_KEY) return { text: "", failure: "config" };

  const opts = { ...DEFAULT_CONFIG, ...config };
  const maxRetries = opts.maxRetries || 3;
  let failure: GeminiFailure | null = null;
  // Total budget (opt-in, totalTimeoutMs). 0 = no deadline → unchanged behaviour.
  const deadline = opts.totalTimeoutMs && opts.totalTimeoutMs > 0 ? Date.now() + opts.totalTimeoutMs : 0;
  const timeLeft = () => (deadline ? deadline - Date.now() : Infinity);
  // Per-request limit = the smaller of timeoutMs and what is left of the total budget.
  const requestLimit = (): number | undefined => {
    const left = deadline ? Math.max(1, timeLeft()) : undefined;
    if (opts.timeoutMs && left !== undefined) return Math.min(opts.timeoutMs, left);
    return opts.timeoutMs || left;
  };

  for (const model of MODEL_CHAIN) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${GEMINI_API_KEY}`;
    let withThinking = true;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      if (timeLeft() <= 0) return { text: "", failure: worse(failure, "timeout") }; // total budget used up
      const limit = requestLimit();
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: buildGenerationConfig(opts, withThinking),
          }),
          ...(limit ? { signal: AbortSignal.timeout(limit) } : {}),
        });

        if (res.ok) {
          const data = await res.json();
          const text = joinParts(data);
          if (text) return { text, failure: null };
          failure = worse(failure, "blocked");
          break; // empty answer (e.g. safety block) — try the next model
        }
        // A model that doesn't accept the thinking setting: ask once more without it.
        if (res.status === 400 && withThinking && opts.thinkingLevel) {
          withThinking = false;
          attempt--;
          continue;
        }
        const cause = await classifyHttpFailure(res);
        failure = worse(failure, cause);
        // A bad key fails the same way on every model: stop here.
        if (cause === "config") return { text: "", failure };
        // Busy / rate limited: one short retry, then move on to the next model
        // straight away (a student shouldn't wait 10+ seconds on one model).
        if (res.status === 429 && cause === "busy" && attempt < maxRetries) {
          await sleep(800);
          continue;
        }
        break; // 429 again, quota, 5xx, 404 (model gone) → next model
      } catch (err) {
        const name = (err as Error)?.name;
        failure = worse(failure, name === "TimeoutError" || name === "AbortError" ? "timeout" : "network");
        if (timeLeft() <= 0) return { text: "", failure }; // aborted by the total budget
        if (name === "TimeoutError" || name === "AbortError") break; // don't wait 30 s twice on one model
        if (attempt < maxRetries) {
          await sleep(600);
          continue;
        }
        break;
      }
    }
  }

  return { text: "", failure: failure ?? "busy" };
}

/**
 * Call Gemini and return raw text response.
 * Handles retries (429), model fallback, and errors.
 * Returns empty string on failure (never throws).
 */
export async function callGemini(
  prompt: string,
  config: GeminiConfig = {}
): Promise<string> {
  return (await callGeminiDetailed(prompt, config)).text;
}

/** The answer text. Skips "thought" parts, joins the rest. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function joinParts(data: any): string {
  const parts = data?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.filter((p) => !p?.thought && typeof p?.text === "string").map((p) => p.text).join("");
}

/**
 * Stream Gemini text as it is generated.
 *
 * Uses the SSE streaming endpoint (streamGenerateContent?alt=sse) so the
 * caller can forward text chunks to the client the moment they arrive — the
 * first words show up in a few hundred ms instead of waiting for the whole
 * answer. Keeps the same model-fallback chain and key handling as callGemini.
 *
 * Yields incremental text pieces (not cumulative). On total failure it yields
 * nothing (the route should fall back to the non-streaming path).
 */
export async function* callGeminiStream(
  prompt: string,
  config: GeminiConfig = {}
): AsyncGenerator<string, void, unknown> {
  if (!GEMINI_API_KEY) return;

  const opts = { ...DEFAULT_CONFIG, ...config };

  for (const model of MODEL_CHAIN) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:streamGenerateContent?alt=sse&key=${GEMINI_API_KEY}`;

    try {
      const send = (withThinking: boolean) => fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: buildGenerationConfig(opts, withThinking),
        }),
      });
      let res = await send(true);
      // A model that doesn't accept the thinking setting: ask once more without it.
      if (res.status === 400 && opts.thinkingLevel) res = await send(false);

      // Model unavailable / rate limited — try the next model in the chain.
      if (!res.ok || !res.body) {
        continue;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let emittedAny = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        // SSE frames are separated by blank lines; each "data:" line holds a
        // JSON chunk. Process complete lines, keep the remainder buffered.
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith("data:")) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === "[DONE]") continue;
          try {
            const json = JSON.parse(payload);
            const piece: string = joinParts(json);
            if (piece) {
              emittedAny = true;
              yield piece;
            }
          } catch {
            // Partial/invalid JSON frame — skip it.
          }
        }
      }

      // If this model produced output, we're done. Otherwise fall through to
      // the next model in the chain.
      if (emittedAny) return;
    } catch {
      // Network error — try the next model.
      continue;
    }
  }
}

/**
 * Call Gemini and parse response as JSON.
 * Automatically strips markdown code blocks (```json ... ```).
 * Returns null on failure (never throws).
 */
export async function callGeminiJSON<T = unknown>(
  prompt: string,
  config: GeminiConfig = {}
): Promise<T | null> {
  const rawText = await callGemini(prompt, config);
  if (!rawText) return null;

  try {
    const cleaned = rawText
      .replace(/```json\s*/g, "")
      .replace(/```\s*/g, "")
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

/**
 * Check if Gemini API key is configured
 */
export function isGeminiConfigured(): boolean {
  return !!GEMINI_API_KEY;
}

// ---------------------------------------------------------------------------
// Embeddings (for RAG / semantic search over study material)
// ---------------------------------------------------------------------------

// Gemini embedding model. gemini-embedding-001 defaults to 3072 dims but
// supports a configurable output size; we request 768 to match the
// MaterialChunk.embedding vector(768) column. If you ever change EMBED_DIM,
// update the DB column dimension (migration) to match.
export const EMBED_MODEL = "gemini-embedding-001";
export const EMBED_DIM = 768;

/**
 * Embed a single piece of text into a 768-dim vector.
 *
 * - `taskType` tunes the embedding: use "RETRIEVAL_DOCUMENT" when indexing
 *   study material, and "RETRIEVAL_QUERY" when embedding a student's question.
 *   Matching the task types improves retrieval quality.
 * - Returns null on failure (never throws) so callers can degrade gracefully.
 */
export async function embedText(
  text: string,
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_QUERY",
  maxRetries = 3
): Promise<number[] | null> {
  if (!GEMINI_API_KEY) return null;
  const clean = (text || "").trim();
  if (!clean) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBED_MODEL}:embedContent?key=${GEMINI_API_KEY}`;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: `models/${EMBED_MODEL}`,
          content: { parts: [{ text: clean }] },
          taskType,
          // Request 768 dims so vectors fit the vector(768) DB column.
          outputDimensionality: EMBED_DIM,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const values: number[] | undefined = data?.embedding?.values;
        if (Array.isArray(values) && values.length === EMBED_DIM) {
          // gemini-embedding-001 does NOT normalize when a reduced
          // outputDimensionality is requested, so we L2-normalize here to make
          // cosine similarity (pgvector <=>) behave correctly.
          return l2Normalize(values);
        }
        // Unexpected shape — don't retry, it won't fix itself.
        return null;
      }

      if (res.status === 429) {
        await sleep(attempt * 2000); // rate limited — back off
        continue;
      }
      if (res.status === 503 || res.status === 500) {
        await sleep(attempt * 1500); // transient — retry
        continue;
      }
      // 4xx other than 429 — won't succeed on retry.
      return null;
    } catch {
      if (attempt < maxRetries) {
        await sleep(attempt * 1500);
        continue;
      }
      return null;
    }
  }

  return null;
}

/**
 * Embed many texts sequentially (keeps us under free-tier rate limits).
 * Returns an array aligned with the input; failed items are null.
 */
export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY" = "RETRIEVAL_DOCUMENT"
): Promise<(number[] | null)[]> {
  const out: (number[] | null)[] = [];
  for (const t of texts) {
    out.push(await embedText(t, taskType));
    await sleep(150); // gentle pacing for the free tier
  }
  return out;
}

/** L2-normalize a vector so cosine distance equals dot-product distance. */
function l2Normalize(vec: number[]): number[] {
  let sum = 0;
  for (const v of vec) sum += v * v;
  const norm = Math.sqrt(sum);
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
