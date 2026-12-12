/**
 * AI grading for student answers (lesson Exercise theory answers + Weekly Streak).
 *
 * FAIL CLOSED: if the AI can't give a clear verdict (not configured, every model
 * busy, timed out, empty or broken JSON), the answer is NOT graded. Callers must
 * then return `aiUnavailableResponse()` and save nothing, so the student can
 * simply submit the same answer again later. An answer is never passed (or
 * failed) without a real AI verdict.
 */
import { NextResponse } from "next/server";
import { callGeminiJSON, isGeminiConfigured } from "@/app/lib/gemini";

export const AI_UNAVAILABLE_CODE = "AI_UNAVAILABLE";
export const AI_UNAVAILABLE_MESSAGE =
  "Our answer checker is busy right now. Your answer hasn't been graded yet, please try again in a minute.";
/**
 * Total time for one grading, across all fallback models. Kept under nginx's
 * default 60s proxy_read_timeout (production runs behind nginx) so the student
 * always gets our "checker busy" message instead of a 504 from nginx.
 */
export const AI_GRADING_TIMEOUT_MS = 50_000;

export interface AiGrade {
  passed: boolean;
  feedback: string;
}

/** Read the verdict; accepts a real boolean or the strings "true"/"false". */
function toVerdict(v: unknown): boolean | null {
  if (v === true || v === "true") return true;
  if (v === false || v === "false") return false;
  return null;
}

/** Ask the AI for a pass/fail verdict. Returns null when there is no clear verdict. */
export async function gradeWithAI(prompt: string): Promise<AiGrade | null> {
  if (!isGeminiConfigured()) return null;

  const result = await callGeminiJSON<{ passed?: unknown; feedback?: unknown }>(prompt, {
    temperature: 0.3,
    // Room for the model's thinking + the small JSON (256 could cut the JSON off).
    maxOutputTokens: 1024,
    responseMimeType: "application/json",
    totalTimeoutMs: AI_GRADING_TIMEOUT_MS, // total across all fallback models
  });
  if (!result || typeof result !== "object") return null;

  const passed = toVerdict(result.passed);
  if (passed === null) return null;
  return { passed, feedback: typeof result.feedback === "string" ? result.feedback : "" };
}

/** 503 "checker busy" answer. Nothing was saved, so the same answer can be sent again. */
export function aiUnavailableResponse(): NextResponse {
  return NextResponse.json(
    { success: false, code: AI_UNAVAILABLE_CODE, message: AI_UNAVAILABLE_MESSAGE },
    { status: 503, headers: { "Retry-After": "30" } }
  );
}
