import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { requestWithdrawal } from "@/app/services/parent-withdraw.service";

// Public endpoint (the parent has no login). 5 requests per hour per IP.
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 5 });

const schema = z.object({ email: z.string().max(255) });

/**
 * POST /api/parent/withdraw/request   body: { email }  (the CHILD's CodingKida email)
 * Emails a withdrawal link to the parent address on file. The answer is always the same,
 * so the page can't be used to find out which emails have an account.
 */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  if (!limiter.check(ip)) return apiError(429, "Too many requests. Please try again in an hour.");

  const result = await parseBody(req, schema);
  if (result.error) return result.error;

  await requestWithdrawal(result.data.email);
  return apiSuccess({
    message: "If this email has a CodingKida account with a parent email on file, we sent a link to that parent email.",
  });
}
