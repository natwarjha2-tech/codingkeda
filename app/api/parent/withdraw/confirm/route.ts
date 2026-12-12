import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { confirmWithdrawal, WithdrawError } from "@/app/services/parent-withdraw.service";
import { logger } from "@/app/lib/logger";

const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 20 });

const schema = z.object({ token: z.string().min(10).max(2000) });

/** POST /api/parent/withdraw/confirm   body: { token }  (from the emailed link) */
export async function POST(req: NextRequest) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
  if (!limiter.check(ip)) return apiError(429, "Too many requests. Please try again later.");

  const result = await parseBody(req, schema);
  if (result.error) return result.error;

  try {
    const { child } = await confirmWithdrawal(result.data.token);
    return apiSuccess({ child, message: "Consent withdrawn." });
  } catch (err) {
    if (err instanceof WithdrawError) return apiError(err.status, err.message);
    logger.error("parent-withdraw", "confirm_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Something went wrong. Please try again.");
  }
}
