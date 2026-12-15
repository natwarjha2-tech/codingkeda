import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { isGuestRole } from "@/app/lib/guest";
import { logger } from "@/app/lib/logger";
import { AI_SENDER_ID } from "@/app/lib/lesson-chat";
import { publicName } from "@/app/lib/name";

/**
 * "Hide this user's messages" in the group chats (lesson chat and live-class chat).
 *
 * It only changes what the BLOCKER sees: the other student is not told, keeps chatting, and nothing
 * is removed from the chat. The apps hide messages from blocked senders when they draw the chat, so
 * the chat endpoints themselves are untouched. Teachers/instructors and Codo can't be hidden (a
 * student would lose the answers to their doubts); they can still be reported.
 *
 *   GET                 → { blocks: [{ userId, name }] }
 *   POST   { userId }   → hide that user's messages
 *   DELETE { userId }   → show them again
 */
const MAX_BLOCKS = 200;

export async function GET(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const rows = await prisma.userChatBlock.findMany({
      where: { blockerId: user!.userId },
      orderBy: { createdAt: "desc" },
      take: MAX_BLOCKS,
      select: { blockedUserId: true },
    });
    const ids = rows.map((r) => r.blockedUserId);
    const users = ids.length ? await prisma.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true } }) : [];
    // Only students can be hidden, and other students see a student as first name + last initial.
    const names = new Map(users.map((u) => [u.id, publicName(u.name)]));
    return apiSuccess({ blocks: ids.map((id) => ({ userId: id, name: names.get(id) ?? "Student" })) });
  } catch (err) {
    logger.error("chat-blocks", "get_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not load your hidden users.");
  }
}

async function readUserId(req: NextRequest): Promise<string> {
  const body = (await req.json().catch(() => ({}))) as { userId?: unknown };
  return typeof body.userId === "string" ? body.userId.trim().slice(0, 100) : "";
}

export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    if (isGuestRole(user!.role)) return apiError(403, "Sign up for free to hide a user.");

    const targetId = await readUserId(req);
    if (!targetId) return apiError(400, "userId is required.");
    if (targetId === user!.userId) return apiError(400, "You can't hide yourself.");
    if (targetId === AI_SENDER_ID) return apiError(400, "Codo's answers can't be hidden.");

    const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, role: true, email: true } });
    if (!target) return apiError(404, "User not found.");

    const isStaff = target.role === "admin" || target.role === "super-admin";
    let isInstructor = false;
    if (!isStaff && target.email) {
      const course = await prisma.course.findFirst({ where: { instructorEmail: target.email.toLowerCase() }, select: { id: true } });
      isInstructor = !!course;
    }
    if (isStaff || isInstructor) {
      return apiError(400, "You can't hide a teacher's messages. If something is wrong, report the message.");
    }

    const count = await prisma.userChatBlock.count({ where: { blockerId: user!.userId } });
    if (count >= MAX_BLOCKS) return apiError(400, "You have hidden many users already. Show some of them again first.");

    await prisma.userChatBlock.upsert({
      where: { blockerId_blockedUserId: { blockerId: user!.userId, blockedUserId: targetId } },
      create: { blockerId: user!.userId, blockedUserId: targetId },
      update: {},
    });
    return apiSuccess({ message: "Done. You won't see this user's messages in chats." });
  } catch (err) {
    logger.error("chat-blocks", "post_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not hide this user. Please try again.");
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const targetId = await readUserId(req);
    if (!targetId) return apiError(400, "userId is required.");
    await prisma.userChatBlock.deleteMany({ where: { blockerId: user!.userId, blockedUserId: targetId } });
    return apiSuccess({ message: "You will see this user's messages again." });
  } catch (err) {
    logger.error("chat-blocks", "delete_failed", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not show this user again. Please try again.");
  }
}
