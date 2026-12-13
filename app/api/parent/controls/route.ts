import { NextRequest } from "next/server";
import { z } from "zod";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { logger } from "@/app/lib/logger";
import {
  requestControlsLink, getControls, setChatDisabled, setReports, ParentControlsError,
} from "@/app/services/parent-controls.service";

// Public (the parent has no login): limits per IP.
const requestLimiter = createRateLimiter({ windowMs: 60 * 60_000, max: 5 });
const useLimiter = createRateLimiter({ windowMs: 60 * 60_000, max: 30 });

const ip = (req: NextRequest) =>
  req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";

const schema = z.union([
  z.object({ action: z.literal("request"), email: z.string().max(255) }),
  z.object({ action: z.literal("get"), token: z.string().min(10).max(2000) }),
  z.object({ action: z.literal("set"), token: z.string().min(10).max(2000), chatDisabled: z.boolean() }),
  z.object({ action: z.literal("setReports"), token: z.string().min(10).max(2000), on: z.boolean() }),
]);

/**
 * POST /api/parent/controls
 *   { action: "request", email }                 email the parent a controls link
 *   { action: "get", token }                     read the current setting
 *   { action: "set", token, chatDisabled }       switch chat off (true) or on (false)
 *   { action: "setReports", token, on }          weekly WhatsApp report on (true) or off (false)
 */
export async function POST(req: NextRequest) {
  const result = await parseBody(req, schema);
  if (result.error) return result.error;
  const body = result.data;

  try {
    if (body.action === "request") {
      if (!requestLimiter.check(ip(req))) return apiError(429, "Too many requests. Please try again in an hour.");
      await requestControlsLink(body.email);
      return apiSuccess({
        message: "If this email has a CodingKida account with a parent email on file, we sent a link to that parent email.",
      });
    }
    if (!useLimiter.check(ip(req))) return apiError(429, "Too many requests. Please try again later.");
    if (body.action === "get") return apiSuccess(await getControls(body.token));
    if (body.action === "setReports") return apiSuccess(await setReports(body.token, body.on));
    return apiSuccess(await setChatDisabled(body.token, body.chatDisabled));
  } catch (err) {
    if (err instanceof ParentControlsError) return apiError(err.status, err.message);
    logger.error("parent-controls", "failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Something went wrong. Please try again.");
  }
}
