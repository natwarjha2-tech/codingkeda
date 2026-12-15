import { prisma } from "@/app/lib/prisma";

/**
 * A chat message that support removed after a report. The row stays in the database (the report
 * record points at it), but its text is never sent to the apps again: they get this notice instead.
 * Older app builds don't know the `removed` flag; they simply show the notice as the message text.
 */
export const REMOVED_MESSAGE_TEXT = "This message was removed by CodingKida support.";

/** The text the apps should get for a message: the notice when it was removed, else the real text. */
export function visibleChatText(text: string, removedAt: Date | null | undefined): string {
  return removedAt ? REMOVED_MESSAGE_TEXT : text;
}

/** Remove (or bring back) one message. Returns false when the message does not exist. */
export async function setChatMessageRemoved(kind: "live" | "lesson", messageId: string, removed: boolean): Promise<boolean> {
  const data = { removedAt: removed ? new Date() : null };
  const r = kind === "live"
    ? await prisma.liveChatMessage.updateMany({ where: { id: messageId }, data })
    : await prisma.lessonChatMessage.updateMany({ where: { id: messageId }, data });
  return r.count > 0;
}

/** Which of these messages are removed right now (for the admin queue). */
export async function removedMessageIds(kind: "live" | "lesson", ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const rows = kind === "live"
    ? await prisma.liveChatMessage.findMany({ where: { id: { in: ids }, removedAt: { not: null } }, select: { id: true } })
    : await prisma.lessonChatMessage.findMany({ where: { id: { in: ids }, removedAt: { not: null } }, select: { id: true } });
  return new Set(rows.map((r) => r.id));
}
