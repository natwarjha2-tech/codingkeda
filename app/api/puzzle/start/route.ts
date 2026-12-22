import { NextRequest } from "next/server";
import { apiError, apiSuccess } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { clientIp } from "@/app/lib/otp-guard";
import { startPuzzle } from "@/app/lib/puzzle/contest";
import { currentContestState } from "@/app/lib/puzzle/participants";

export const dynamic = "force-dynamic";

const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 40 }); // per IP per hour

/**
 * POST /api/puzzle/start — public (no account needed to play).
 * Returns 5 random questions (no answers) and a signed start token. The server's
 * clock starts now; the time taken is measured from here to /api/puzzle/finish.
 */
export async function POST(req: NextRequest) {
  const state = await currentContestState();
  if (state === "not_started") return apiError(403, "The puzzle contest hasn't started yet. See you on the start date!");
  if (state === "closed") return apiError(403, "The puzzle contest has closed. Thank you for playing!");
  if (!limiter.check(`puzzle-start:${clientIp(req)}`)) return apiError(429, "Too many tries. Please wait a little and try again.");
  const { token, questions } = startPuzzle();
  return apiSuccess({ token, questions });
}
