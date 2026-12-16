import { NextRequest } from "next/server";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { logger } from "@/app/lib/logger";
import { unsubscribeReports, ParentControlsError } from "@/app/services/parent-controls.service";

// Public (the parent has no login): limit per IP.
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 30 });

const ip = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

/**
 * POST /api/parent/report-unsubscribe?token=...
 * Stops the weekly progress report (WhatsApp and email) for one child.
 * Used by the "Stop weekly reports" page and by mail apps' one-click
 * "Unsubscribe" button (RFC 8058: they POST "List-Unsubscribe=One-Click").
 * POST only, so link scanners that open (GET) the URL can't unsubscribe anyone.
 */
export async function POST(req: NextRequest) {
  const token = req.nextUrl.searchParams.get("token") || "";
  if (token.length < 10 || token.length > 2000) return apiError(400, "This link is not valid.");
  if (!limiter.check(ip(req))) return apiError(429, "Too many requests. Please try again later.");
  try {
    return apiSuccess(await unsubscribeReports(token));
  } catch (err) {
    if (err instanceof ParentControlsError) return apiError(err.status, err.message);
    logger.error("parent-controls", "unsubscribe_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Something went wrong. Please try again.");
  }
}
