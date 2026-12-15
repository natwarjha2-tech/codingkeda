import { NextRequest } from "next/server";
import { z } from "zod";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { isGuestRole } from "@/app/lib/guest";
import { logger } from "@/app/lib/logger";
import { REPORT_NOTE_MAX } from "@/app/lib/chat-report-rules";
import { submitChatReport } from "@/app/services/chat-report.service";

// 10 reports per hour per student: enough for real use, too few to flood staff with noise.
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });

const schema = z.object({
  kind: z.enum(["live", "lesson"]),
  messageId: z.string().min(1).max(100),
  /** Why (see REPORT_REASONS). Older app builds don't send it: they count as "other". */
  reasonCode: z.string().max(40).optional(),
  /** The student's own words ("Other"). `reason` is the name older app builds use. */
  note: z.string().max(REPORT_NOTE_MAX).optional(),
  reason: z.string().max(REPORT_NOTE_MAX).optional(),
});

/**
 * POST /api/chat/report   body: { kind: "live" | "lesson", messageId, reasonCode?, note? }
 *
 * A signed-in student reports a chat message. The server looks up who sent it (the app can't say),
 * saves the report with a copy of the message, and emails the support team when the report is
 * serious or when 3 different students reported the same message. See chat-report.service.ts.
 */
export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error) return error;
  if (isGuestRole(user!.role)) return apiError(403, "Sign up for free to report a message.");
  if (!limiter.check(user!.userId)) return apiError(429, "You have sent many reports. Please try again later.");

  const result = await parseBody(req, schema);
  if (result.error) return result.error;
  const { kind, messageId, reasonCode, note, reason } = result.data;

  try {
    const r = await submitChatReport({ kind, messageId, reporterId: user!.userId, reasonCode, note: note ?? reason });
    if (r.status >= 400) return apiError(r.status, r.message);
    return apiSuccess({ message: r.message }, r.status);
  } catch (err) {
    logger.error("chat-report", "failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not send your report. Please try again.");
  }
}
