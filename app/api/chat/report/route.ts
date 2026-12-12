import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { parseBody } from "@/app/lib/validation";
import { isGuestRole } from "@/app/lib/guest";
import { logger } from "@/app/lib/logger";
import { sendEmailChecked } from "@/app/lib/mail";
import { LEGAL } from "@/app/lib/legal";

// 10 reports per hour per student: enough for real use, too few to flood staff with noise.
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 10 });

const schema = z.object({
  kind: z.enum(["live", "lesson"]),
  messageId: z.string().min(1).max(100),
  reason: z.string().max(300).optional(),
});

/**
 * POST /api/chat/report   body: { kind: "live" | "lesson", messageId, reason? }
 *
 * A signed-in student reports a chat message. The server looks up who sent it (the app can't say),
 * saves the report, and emails the support team so a person can look at it quickly.
 * The message text is not copied; staff read it from the chat table by id.
 */
export async function POST(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error) return error;
  if (isGuestRole(user!.role)) return apiError(403, "Sign up for free to report a message.");
  if (!limiter.check(user!.userId)) return apiError(429, "You have sent many reports. Please try again later.");

  const result = await parseBody(req, schema);
  if (result.error) return result.error;
  const { kind, messageId, reason } = result.data;

  try {
    const msg =
      kind === "live"
        ? await prisma.liveChatMessage.findUnique({ where: { id: messageId }, select: { senderId: true } })
        : await prisma.lessonChatMessage.findUnique({ where: { id: messageId }, select: { senderId: true } });
    if (!msg) return apiError(404, "That message was not found.");
    if (msg.senderId === user!.userId) return apiError(400, "You can't report your own message.");

    try {
      await prisma.chatReport.create({
        data: {
          reporterId: user!.userId,
          kind,
          messageId,
          reportedUserId: msg.senderId,
          reason: (reason ?? "").trim(),
        },
      });
    } catch (err) {
      // Reporting the same message twice is fine: it is already on file.
      if ((err as { code?: string })?.code !== "P2002") throw err;
      return apiSuccess({ message: "Thank you. We already have your report and will look at it." });
    }

    logger.warn("chat-report", "reported", { kind, messageId, reporterId: user!.userId, reportedUserId: msg.senderId });
    // Tell the team right away. A failed email must not fail the report (it is saved already).
    void sendEmailChecked(
      LEGAL.supportEmail,
      "CodingKida: a chat message was reported",
      `<p>A student reported a ${kind} chat message.</p>
       <ul><li>Message id: ${messageId}</li><li>Sender id: ${msg.senderId}</li><li>Reporter id: ${user!.userId}</li></ul>
       <p>Look it up in the ${kind === "live" ? "LiveChatMessage" : "LessonChatMessage"} table and the ChatReport table (status "open").</p>`,
    ).catch(() => false);

    return apiSuccess({ message: "Thank you. We will look at this message." }, 201);
  } catch (err) {
    logger.error("chat-report", "failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not send your report. Please try again.");
  }
}
