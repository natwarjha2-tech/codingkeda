import { NextRequest } from "next/server";
import { createHash } from "crypto";
import { apiSuccess, apiError } from "@/app/lib/response";
import { requireAuth } from "@/app/lib/middleware";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { callGeminiJSON, isGeminiConfigured } from "@/app/lib/gemini";

/**
 * POST /api/code/analyze-complexity   body: { code, language }
 * Time/Space complexity (Big-O) of the student's own code, by AI.
 *
 * Called ONLY when the student taps "My Complexity" (the apps no longer call it
 * after every Run/Submit). Cost and reliability:
 *  - login required (it spends AI credit)
 *  - the same code + language is answered from memory, no second AI call
 *  - at most 10 per minute per student
 *  - gives up after ~12 s with a friendly "try again" instead of hanging
 */

type Cx = { timeComplexity: string; spaceComplexity: string };

const limiter = createRateLimiter({ windowMs: 60_000, max: 10 });
const CACHE_MAX = 2000;
const g = globalThis as unknown as { __ckCxCache?: Map<string, Cx> };
const cache: Map<string, Cx> = (g.__ckCxCache ??= new Map());

/** Same program with different spacing / blank lines = same answer. */
function keyFor(code: string, language: string): string {
  const norm = code.replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim() !== "").join("\n");
  return createHash("sha256").update(`${language}\n${norm}`).digest("hex");
}

const looksLikeBigO = (s: unknown): s is string => typeof s === "string" && /^O\(.{1,40}\)$/.test(s.trim());

export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    const body = (await req.json().catch(() => ({}))) as { code?: unknown; language?: unknown };
    const code = typeof body.code === "string" ? body.code : "";
    const language = typeof body.language === "string" ? body.language.trim().toLowerCase().slice(0, 20) : "code";
    if (code.trim().length < 10) return apiError(400, "Code is too short to analyze.");

    const key = keyFor(code.slice(0, 4000), language);
    const hit = cache.get(key);
    if (hit) return apiSuccess({ ...hit, cached: true });

    if (!limiter.check(user!.userId)) {
      return apiError(429, "You've checked a lot just now. Please wait a minute and try again.");
    }
    if (!isGeminiConfigured()) return apiError(503, "AI service not configured.");

    const prompt = `Analyze this ${language} code's time and space complexity.\n\n${code.slice(0, 2000)}\n\nReturn JSON only: {"timeComplexity":"O(...)","spaceComplexity":"O(...)"}`;

    const result = await callGeminiJSON<Cx>(prompt, {
      temperature: 0.1,
      // Room for the model's short "thinking" too; 100 tokens could cut the answer off.
      maxOutputTokens: 1024,
      responseMimeType: "application/json",
      maxRetries: 1,
      timeoutMs: 8_000,
      totalTimeoutMs: 12_000,
    });

    if (looksLikeBigO(result?.timeComplexity) && looksLikeBigO(result?.spaceComplexity)) {
      const cx = { timeComplexity: result!.timeComplexity.trim(), spaceComplexity: result!.spaceComplexity.trim() };
      if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string); // drop the oldest
      cache.set(key, cx);
      return apiSuccess(cx);
    }

    return apiError(503, "AI is busy right now. Please try again in a moment.");
  } catch {
    return apiError(500, "Analysis failed.");
  }
}
