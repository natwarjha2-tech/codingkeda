import { NextResponse } from "next/server";
import type { GeminiFailure } from "@/app/lib/gemini";

/**
 * Student-facing messages for when Codo can't answer.
 *
 * Every app (website, desktop, mobile) shows the server's `message` as Codo's
 * reply, so wording lives here only. Each reply says what happened, whether it
 * is the student's fault, what to do next, and that no spark was used. Raw
 * provider errors are never shown to students.
 *
 * Body: { success: false, code, message, retryAfterSeconds?, sparks? }
 */
export type CodoErrorCode = "CODO_BUSY" | "CODO_SLOW" | "CODO_UNAVAILABLE" | "CODO_CANT_ANSWER" | "CODO_ERROR";

const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || "codingkidaiscooking@gmail.com";
const NO_SPARK_USED = "Don't worry, this question did not use any of your Codo Sparks.";
const CONTACT = `If this keeps happening, please write to CodingKida support at ${SUPPORT_EMAIL}.`;

interface CodoError {
  status: number;
  code: CodoErrorCode;
  message: string;
  retryAfterSeconds?: number;
}

/** "Lots of students are asking Codo", "technical problem on our side", ... */
export function codoErrorFor(cause: GeminiFailure | "server" | "not_configured", sparksReturned = true): CodoError {
  const spark = sparksReturned ? ` ${NO_SPARK_USED}` : "";
  switch (cause) {
    case "busy":
    case "network":
      return {
        status: 429,
        code: "CODO_BUSY",
        retryAfterSeconds: 30,
        message: `🙋 Lots of students are asking Codo right now, so all of Codo's helpers are busy. Please wait about 30 seconds and ask again.${spark}`,
      };
    case "timeout":
      return {
        status: 504,
        code: "CODO_SLOW",
        retryAfterSeconds: 60,
        message: `🐢 Codo is taking too long to think right now. Please ask again in a minute.${spark}`,
      };
    case "blocked":
      return {
        status: 422,
        code: "CODO_CANT_ANSWER",
        message: `🤔 Codo couldn't answer that one. Try asking it in a different way, for example about coding or your lessons.${spark}`,
      };
    case "quota":
    case "config":
    case "not_configured":
      return {
        status: 503,
        code: "CODO_UNAVAILABLE",
        message: `🛠️ Codo is taking a short break because of a technical problem on our side. It's not your fault, and our team is fixing it. Please try again later.${spark}\n\n${CONTACT}`,
      };
    case "server":
    default:
      return {
        status: 500,
        code: "CODO_ERROR",
        message: `😕 Something went wrong on our side. Please try again in a moment.${spark}\n\n${CONTACT}`,
      };
  }
}

/** JSON response for a Codo failure (adds the student's updated spark counter). */
export function codoErrorResponse(err: CodoError, extra: Record<string, unknown> = {}): NextResponse {
  const headers: Record<string, string> = {};
  if (err.retryAfterSeconds) headers["Retry-After"] = String(err.retryAfterSeconds);
  return NextResponse.json(
    { success: false, code: err.code, message: err.message, ...(err.retryAfterSeconds ? { retryAfterSeconds: err.retryAfterSeconds } : {}), ...extra },
    { status: err.status, headers },
  );
}

/** Causes the CodingKida team must fix (logged as errors, not warnings). */
export const isOurProblem = (cause: GeminiFailure | null) => cause === "quota" || cause === "config";
