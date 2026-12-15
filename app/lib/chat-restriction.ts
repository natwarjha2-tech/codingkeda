/**
 * Support can turn a student's chat off for a while (after a report). Reading chat still works;
 * only sending is stopped. The check is written to FAIL OPEN: if the lookup itself fails, the
 * student is not blocked, so a database hiccup can never break the chat for everyone.
 */
import { prisma } from "@/app/lib/prisma";

export type ChatScope = "live" | "lesson";

/** The message to show a muted student, or null when the student may chat. */
export async function chatMuteMessage(userId: string, scope: ChatScope): Promise<string | null> {
  try {
    const now = new Date();
    const row = await prisma.chatRestriction.findFirst({
      where: { userId, liftedAt: null, until: { gt: now }, scope: { in: ["all", scope] } },
      orderBy: { until: "desc" },
      select: { until: true },
    });
    if (!row) return null;
    const when = row.until.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
    return `Chat is turned off for your account until ${when}. You can still read the chat. If you think this is a mistake, please write to support.`;
  } catch {
    return null;
  }
}
