import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { clientIp } from "@/app/lib/otp-guard";
import { finishPuzzle } from "@/app/lib/puzzle/contest";

export const dynamic = "force-dynamic";

const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 40 }); // per IP per hour

/**
 * POST /api/puzzle/finish — public. Body: { token, answers: number[] }.
 * The student pressed Submit: the server locks the answers and stops the clock
 * (milliseconds). Returns a signed finish token; the score is only worked out
 * when a registered student sends it to /api/puzzle/submit.
 */
export async function POST(req: NextRequest) {
  if (!limiter.check(`puzzle-finish:${clientIp(req)}`)) return apiError(429, "Too many tries. Please wait a little and try again.");
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return apiError(400, "Invalid request.");
  const r = finishPuzzle(body.token, body.answers);
  if ("error" in r) return apiError(400, r.error);
  return apiSuccess({ finishToken: r.token, timeTakenMs: r.timeTakenMs });
}
