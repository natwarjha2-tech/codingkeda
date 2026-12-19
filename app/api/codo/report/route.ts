import { NextRequest } from "next/server";
import { createHash } from "crypto";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { isGuestRole } from "@/app/lib/guest";
import { logger } from "@/app/lib/logger";
import { REPORT_NOTE_MAX, severityFor } from "@/app/lib/chat-report-rules";

// Same limit as chat reports: 10 an hour per student.
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });

/** Reasons the app can send for an AI answer (codes from chat-report-rules, so the admin queue shows their labels). */
const CODO_REASONS = ["off_topic", "abusive", "sexual", "other"] as const;

const schema = z.object({
  /** The Codo answer as the student saw it. Codo answers are not stored, so the app sends the text. */
  text: z.string().min(1).max(20000),
  reasonCode: z.enum(CODO_REASONS).optional(),
  note: z.string().max(REPORT_NOTE_MAX).optional(),
  /** Where the answer was shown, e.g. "mentor", "asknow", "quiz:<id>", "exercise:<id>". */
  context: z.string().max(120).optional(),
});

/**
 * POST /api/codo/report   body: { text, reasonCode?, note?, context? }
 *
 * A signed-in student reports a Codo (AI) answer as wrong, harmful or inappropriate (Google Play
 * AI-generated content policy: users must be able to report AI output inside the app).
 * Saved in the ChatReport table with kind "codo", so it appears in the admin chat-reports queue.
 * messageId is a hash of the answer text, so several students reporting the same answer form one case.
 */
export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error) return error;
  if (isGuestRole(user!.role)) return apiError(403, "Sign up for free to report an answer.");
  if (!limiter.check(user!.userId)) return apiError(429, "You have sent many reports. Please try again later.");

  const result = await parseBody(req, schema);
  if (result.error) return result.error;
  const { text, reasonCode = "off_topic", note, context } = result.data;

  const messageId = createHash("sha256").update(text.trim()).digest("hex").slice(0, 40);
  try {
    const existing = await prisma.chatReport.findUnique({
      where: { reporterId_kind_messageId: { reporterId: user!.userId, kind: "codo", messageId } },
      select: { id: true },
    });
    if (existing) return apiSuccess({ message: "You already reported this answer. Thank you!" });

    await prisma.chatReport.create({
      data: {
        reporterId: user!.userId,
        kind: "codo",
        messageId,
        reportedUserId: null,
        reason: (note ?? "").trim(),
        reasonCode,
        severity: severityFor(reasonCode),
        snapshotText: text.slice(0, 8000),
        senderRole: "ai",
        contextId: context ?? null,
      },
    });
    logger.warn("codo-report", "reported", { messageId, reasonCode, by: user!.userId });
    return apiSuccess({ message: "Thanks! Our team will check this answer." }, 201);
  } catch (err) {
    logger.error("codo-report", "failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not send your report. Please try again.");
  }
}
