/**
 * CodingKida — Notification Service
 * 
 * Centralized notification creation, retrieval, and management.
 * All notification logic goes through this service.
 * 
 * Features:
 * - Idempotent creation (DB unique constraint on [userId, idempotencyKey])
 * - Outbox pattern for reliable delivery
 * - Cursor-based sync for clients
 * - User-scoped access (all queries filtered by userId)
 */

import { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";
import {
  CreateNotificationInput,
  NOTIF_PRIORITIES,
} from "@/app/lib/notification-types";

// ═══════════════════════════════════════════════════════
// CREATE NOTIFICATION (Idempotent + Outbox)
// ═══════════════════════════════════════════════════════

/**
 * Create a notification for a user (idempotent).
 * Also creates an outbox entry for push delivery.
 * Returns the notification or null if duplicate.
 */
export async function createNotification(
  input: CreateNotificationInput
): Promise<{ id: string } | null> {
  try {
    // Idempotency: unique constraint on [userId, idempotencyKey] prevents duplicates
    const notification = await prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        category: input.category,
        priority: input.priority || NOTIF_PRIORITIES.NORMAL,
        title: input.title,
        body: input.body,
        metadata: (input.metadata as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        action: (input.action as unknown as Prisma.InputJsonValue) ?? Prisma.JsonNull,
        idempotencyKey: input.idempotencyKey,
        expiresAt: input.expiresAt || null,
      },
    });

    // Create outbox entry for push delivery (non-blocking if fails)
    try {
      await prisma.notificationOutbox.create({
        data: {
          notificationId: notification.id,
          userId: input.userId,
          status: "pending",
        },
      });
    } catch {
      // Outbox creation failure should not fail notification creation
    }

    return { id: notification.id };
  } catch (err: unknown) {
    // Unique constraint violation = duplicate, return null silently
    if (err instanceof Error && err.message.includes("Unique constraint")) {
      return null;
    }
    // P2002 = Prisma unique constraint error code
    if (typeof err === "object" && err !== null && "code" in err && (err as { code: string }).code === "P2002") {
      return null;
    }
    throw err;
  }
}

// ═══════════════════════════════════════════════════════
// RETRIEVE NOTIFICATIONS (Cursor-based sync)
// ═══════════════════════════════════════════════════════

/**
 * Get notifications for a user (cursor-based sync).
 * Returns items newer than `after` timestamp, ordered newest first.
 */
export async function getNotifications(
  userId: string,
  options: { after?: string; limit?: number; excludeTypes?: readonly string[] } = {}
): Promise<{
  items: Array<{
    id: string;
    type: string;
    category: string;
    priority: string;
    title: string;
    body: string;
    metadata: unknown;
    action: unknown;
    read: boolean;
    createdAt: Date;
  }>;
  nextCursor: string | null;
  unreadCount: number;
}> {
  const limit = Math.min(options.limit || 30, 50);

  const where: { userId: string; createdAt?: { gt: Date }; type?: { notIn: string[] } } = { userId };
  if (options.after) {
    where.createdAt = { gt: new Date(options.after) };
  }
  // Optional: a client (the phone app) can ask not to get some types. Others send nothing = unchanged.
  const notIn = options.excludeTypes?.length ? [...options.excludeTypes] : null;
  if (notIn) where.type = { notIn };

  const [items, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: limit,
      select: {
        id: true,
        type: true,
        category: true,
        priority: true,
        title: true,
        body: true,
        metadata: true,
        action: true,
        read: true,
        createdAt: true,
      },
    }),
    prisma.notification.count({
      where: { userId, read: false, ...(notIn ? { type: { notIn } } : {}) },
    }),
  ]);

  const nextCursor =
    items.length === limit ? items[items.length - 1].createdAt.toISOString() : null;

  return { items, nextCursor, unreadCount };
}

/**
 * Get unread count only (lightweight).
 */
export async function getUnreadCount(userId: string, excludeTypes?: readonly string[]): Promise<number> {
  return prisma.notification.count({
    where: { userId, read: false, ...(excludeTypes?.length ? { type: { notIn: [...excludeTypes] } } : {}) },
  });
}

// ═══════════════════════════════════════════════════════
// MARK AS READ
// ═══════════════════════════════════════════════════════

/**
 * Mark a single notification as read.
 */
export async function markAsRead(userId: string, notifId: string): Promise<boolean> {
  const result = await prisma.notification.updateMany({
    where: { id: notifId, userId, read: false },
    data: { read: true, readAt: new Date() },
  });
  return result.count > 0;
}

/**
 * Mark all notifications as read for a user.
 */
export async function markAllAsRead(userId: string): Promise<number> {
  const result = await prisma.notification.updateMany({
    where: { userId, read: false },
    data: { read: true, readAt: new Date() },
  });
  return result.count;
}

// ═══════════════════════════════════════════════════════
// DELETE / CLEAR
// ═══════════════════════════════════════════════════════

/**
 * Delete a single notification.
 */
export async function deleteNotification(userId: string, notifId: string): Promise<boolean> {
  const result = await prisma.notification.deleteMany({
    where: { id: notifId, userId },
  });
  return result.count > 0;
}

/**
 * Clear all notifications for a user.
 */
export async function clearAllNotifications(userId: string): Promise<number> {
  const result = await prisma.notification.deleteMany({
    where: { userId },
  });
  return result.count;
}

// ═══════════════════════════════════════════════════════
// EVENT-SPECIFIC HELPERS (Idempotent creators)
// ═══════════════════════════════════════════════════════

/**
 * Notify: Course enrolled successfully after payment.
 */
export async function notifyCourseEnrolled(opts: {
  userId: string;
  courseId: string;
  courseName: string;
  paymentId?: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "course_enrolled",
    category: "payment",
    priority: "HIGH",
    title: "Course Enrolled Successfully 🎉",
    body: `You have successfully enrolled in: ${opts.courseName}`,
    metadata: { courseId: opts.courseId, courseName: opts.courseName, paymentId: opts.paymentId },
    action: { type: "deeplink", target: `/courses/${opts.courseId}` },
    idempotencyKey: `course_enrolled:${opts.userId}:${opts.courseId}`,
  });
}

/**
 * Notify: Payment failed.
 */
export async function notifyPaymentFailed(opts: {
  userId: string;
  courseId: string;
  courseName: string;
  orderId: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "payment_failed",
    category: "payment",
    priority: "HIGH",
    title: "Payment Failed",
    body: `Your payment for "${opts.courseName}" could not be completed. Please try again.`,
    metadata: { courseId: opts.courseId, courseName: opts.courseName, orderId: opts.orderId },
    action: { type: "deeplink", target: "/courses" },
    idempotencyKey: `payment_failed:${opts.orderId}`,
  });
}

/**
 * Notify: New course published (for a specific user).
 * For bulk: call this per-user or use broadcast pattern.
 */
export async function notifyNewCourse(opts: {
  userId: string;
  courseId: string;
  courseName: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "new_course",
    category: "announcement",
    priority: "NORMAL",
    title: "New Course Available 🚀",
    body: `${opts.courseName} is now available on CodingKida. Start learning today.`,
    metadata: { courseId: opts.courseId, courseName: opts.courseName },
    action: { type: "deeplink", target: `/courses/${opts.courseId}` },
    idempotencyKey: `new_course:${opts.courseId}:${opts.userId}`,
  });
}

/**
 * Notify: Achievement earned (quiz rank, badge).
 * Resolves the lesson + course names so the body shows where it was earned.
 */
export async function notifyAchievement(opts: {
  userId: string;
  title: string;
  badgeType: string;
  lessonId: string;
  courseId?: string;
}) {
  // Resolve course → module → lesson names for a clear "where" in the body,
  // matching the coins/achievements hierarchy (Course · Module · Lesson).
  let lessonTitle: string | null = null;
  let moduleTitle: string | null = null;
  let courseTitle: string | null = null;
  try {
    const lesson = await prisma.lesson.findUnique({
      where: { id: opts.lessonId },
      select: { title: true, module: { select: { title: true, course: { select: { title: true } } } } },
    });
    lessonTitle = lesson?.title ?? null;
    moduleTitle = lesson?.module?.title ?? null;
    courseTitle = lesson?.module?.course?.title ?? null;
  } catch {
    // Non-fatal — fall back to the generic body if lookup fails.
  }
  const where = [courseTitle, moduleTitle, lessonTitle].filter(Boolean).join(" › ");
  const body = where
    ? `Congratulations! You earned the "${opts.title}" achievement in ${where}.`
    : `Congratulations! You earned the "${opts.title}" achievement.`;

  return createNotification({
    userId: opts.userId,
    type: "achievement",
    category: "achievement",
    priority: "NORMAL",
    title: "Achievement Unlocked 🏆",
    body,
    metadata: {
      badgeType: opts.badgeType,
      lessonId: opts.lessonId,
      courseId: opts.courseId,
      courseTitle,
      moduleTitle,
      lessonTitle,
    },
    action: { type: "deeplink", target: "/achievements" },
    idempotencyKey: `achievement:${opts.userId}:${opts.lessonId}:${opts.badgeType}`,
  });
}

/**
 * Notify: Course completed + certificate issued (final test passed).
 * The app opens the certificate when this notification is tapped.
 */
export async function notifyCertificateEarned(opts: {
  userId: string;
  courseId: string;
  courseTitle: string;
  code: string;
  percent: number;
}) {
  return createNotification({
    userId: opts.userId,
    type: "certificate_earned",
    category: "achievement",
    priority: "HIGH",
    title: "Course Completed! 🎓",
    body: `You successfully completed ${opts.courseTitle} with ${opts.percent}%. Your certificate is ready — tap to view, download or share it.`,
    metadata: { courseId: opts.courseId, courseTitle: opts.courseTitle, certificateCode: opts.code, percent: opts.percent },
    action: { type: "deeplink", target: `/certificate/${opts.code}` },
    idempotencyKey: `certificate_earned:${opts.userId}:${opts.courseId}`,
  });
}

/**
 * Notify: Weekly streak passed.
 */
export async function notifyWeeklyStreak(opts: {
  userId: string;
  streakId: string;
  courseName: string;
  weekNumber: number;
}) {
  return createNotification({
    userId: opts.userId,
    type: "weekly_streak",
    category: "achievement",
    priority: "NORMAL",
    title: "Weekly Streak Achieved 🔥",
    body: `Congratulations! You earned a ${opts.weekNumber}-week streak in: ${opts.courseName}`,
    metadata: { streakId: opts.streakId, courseName: opts.courseName, weekNumber: opts.weekNumber },
    action: { type: "deeplink", target: "/achievements" },
    idempotencyKey: `streak_pass:${opts.userId}:${opts.streakId}`,
  });
}

/**
 * Notify: Leaderboard winner (coding problems).
 */
export async function notifyLeaderboardWinner(opts: {
  userId: string;
  problemId: string;
  problemTitle: string;
  rank: number;
  coinsAwarded: number;
  courseTitle?: string | null;
  moduleTitle?: string | null;
  lessonTitle?: string | null;
}) {
  // When we know the lesson's course/module/lesson, show the same
  // Course › Module › Lesson breadcrumb the quiz notifications use.
  const hierarchy = [opts.courseTitle, opts.moduleTitle, opts.lessonTitle]
    .filter(Boolean)
    .join(" › ");
  const where = hierarchy || opts.problemTitle;
  return createNotification({
    userId: opts.userId,
    type: "leaderboard_winner",
    category: "achievement",
    priority: "NORMAL",
    title: `🏆 Leaderboard Rank #${opts.rank}!`,
    body: `You secured rank #${opts.rank} in "${opts.problemTitle}" and earned ${opts.coinsAwarded} coins!\n${where}`,
    metadata: {
      problemId: opts.problemId,
      problemTitle: opts.problemTitle,
      rank: opts.rank,
      coinsAwarded: opts.coinsAwarded,
      courseTitle: opts.courseTitle ?? null,
      moduleTitle: opts.moduleTitle ?? null,
      lessonTitle: opts.lessonTitle ?? null,
    },
    action: { type: "deeplink", target: "/coding" },
    idempotencyKey: `leaderboard:${opts.problemId}:${opts.userId}`,
  });
}

/**
 * Notify: Coins earned (quiz reward, coding solve, leaderboard).
 * idempotencyKey should be unique per earning event (e.g., transaction source).
 */
export async function notifyCoinsEarned(opts: {
  userId: string;
  coins: number;
  reason: string;
  idempotencyKey: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "coins_earned",
    category: "achievement",
    priority: "NORMAL",
    title: `Coins Earned 🪙 +${opts.coins}`,
    body: `You earned ${opts.coins} CodingKida coins — ${opts.reason}. Keep learning to earn more!`,
    metadata: { coins: opts.coins, reason: opts.reason },
    action: { type: "deeplink", target: "/coins" },
    idempotencyKey: `coins_earned:${opts.idempotencyKey}`,
  });
}

/**
 * Notify: Coins spent (course discount / mall offer redeem).
 */
export async function notifyCoinsSpent(opts: {
  userId: string;
  coins: number;
  reason: string;
  idempotencyKey: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "coins_spent",
    category: "system",
    priority: "NORMAL",
    title: `Coins Redeemed 🪙 -${opts.coins}`,
    body: `You spent ${opts.coins} CodingKida coins — ${opts.reason}.`,
    metadata: { coins: opts.coins, reason: opts.reason },
    action: { type: "deeplink", target: "/coins" },
    idempotencyKey: `coins_spent:${opts.idempotencyKey}`,
  });
}

/**
 * Notify: Badge lost / rank dropped (achievement changed due to leaderboard shift).
 */
export async function notifyBadgeLost(opts: {
  userId: string;
  lessonId: string;
  oldBadge: string;
  newBadge: string;
  newRank: number;
  /** Which lesson board changed. Default "quiz" (text and key unchanged for quiz badges). */
  area?: "quiz" | "exercise";
}) {
  const exercise = opts.area === "exercise";
  const tip = exercise
    ? "Improve your exercise answers in this lesson to climb back up!"
    : "Re-attempt other quizzes to climb back up!";
  return createNotification({
    userId: opts.userId,
    type: "badge_lost",
    category: "achievement",
    priority: "NORMAL",
    title: "Leaderboard Updated 📊",
    body: `Your rank changed to #${opts.newRank}. Your badge is now "${opts.newBadge}". ${tip} (Your earned coins stay with you.)`,
    metadata: { lessonId: opts.lessonId, oldBadge: opts.oldBadge, newBadge: opts.newBadge, newRank: opts.newRank, area: opts.area ?? "quiz" },
    action: { type: "deeplink", target: "/achievements" },
    // Unique per rank/badge change so each real change notifies once
    idempotencyKey: `badge_lost:${opts.userId}:${opts.lessonId}:${exercise ? "exercise:" : ""}${opts.newBadge}:${opts.newRank}`,
  });
}

/**
 * Notify: Password changed successfully (security alert).
 */
export async function notifyPasswordChanged(opts: {
  userId: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "password_changed",
    category: "system",
    priority: "HIGH",
    title: "Password Changed 🔒",
    body: `Your CodingKida account password was changed successfully. If this wasn't you, please reset your password immediately.`,
    metadata: { changedAt: new Date().toISOString() },
    // One notification per change event (timestamp-based key)
    idempotencyKey: `password_changed:${opts.userId}:${Date.now()}`,
  });
}

/**
 * Notify: Coupon / offer redeemed successfully (CK Mall).
 */
export async function notifyCouponRedeemed(opts: {
  userId: string;
  label: string;      // coupon code or offer name
  detail: string;     // e.g., "10% discount unlocked" / "Offer redeemed"
  idempotencyKey: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "coupon_redeemed",
    category: "announcement",
    priority: "NORMAL",
    title: "Offer Redeemed 🎁",
    body: `${opts.label} — ${opts.detail}. Enjoy your reward on CodingKida!`,
    metadata: { label: opts.label, detail: opts.detail },
    action: { type: "deeplink", target: "/mall" },
    idempotencyKey: `coupon_redeemed:${opts.idempotencyKey}`,
  });
}

/**
 * Notify: Welcome notification on first signup.
 */
export async function notifyWelcome(opts: {
  userId: string;
  name?: string;
}) {
  const who = opts.name ? `, ${opts.name}` : "";
  return createNotification({
    userId: opts.userId,
    type: "welcome",
    category: "announcement",
    priority: "NORMAL",
    title: "Welcome to CodingKida 🚀",
    body: `Hi${who}! Welcome aboard. Explore courses, solve coding challenges, earn coins, and climb the leaderboard. Your learning journey starts now!`,
    metadata: {},
    action: { type: "deeplink", target: "/courses" },
    idempotencyKey: `welcome:${opts.userId}`,
  });
}

/**
 * Notify: Custom admin notification (for a specific user).
 */
export async function notifyCustom(opts: {
  userId: string;
  title: string;
  body: string;
  action?: { type: "deeplink" | "external"; target: string };
  metadata?: Record<string, unknown>;
  idempotencyKey: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "custom",
    category: "announcement",
    priority: "NORMAL",
    title: opts.title,
    body: opts.body,
    metadata: opts.metadata,
    action: opts.action,
    idempotencyKey: opts.idempotencyKey,
  });
}

// ═══════════════════════════════════════════════════════
// LESSON Q&A CHAT HELPERS
// ═══════════════════════════════════════════════════════

/**
 * Notify: A student asked a doubt on a lesson → alert the course instructor.
 * `instructorUserId` is resolved by the caller (via Course.instructorEmail →
 * User.email). One notification per chat message (messageId-based key).
 */
export async function notifyLessonQuestion(opts: {
  instructorUserId: string;
  lessonId: string;
  courseId: string;
  messageId: string;
  studentName: string;
  lessonTitle?: string;
  courseTitle?: string;
  preview: string; // short snippet of the question text
}) {
  const where = [opts.courseTitle, opts.lessonTitle].filter(Boolean).join(" › ");
  return createNotification({
    userId: opts.instructorUserId,
    type: "lesson_question",
    category: "course",
    priority: "HIGH",
    title: "New Lesson Question 💬",
    body: where
      ? `${opts.studentName} asked a question in ${where}: "${opts.preview}"`
      : `${opts.studentName} asked a question: "${opts.preview}"`,
    metadata: {
      lessonId: opts.lessonId,
      courseId: opts.courseId,
      messageId: opts.messageId,
      studentName: opts.studentName,
      lessonTitle: opts.lessonTitle ?? null,
      courseTitle: opts.courseTitle ?? null,
    },
    action: { type: "deeplink", target: `/lesson/${opts.lessonId}` },
    idempotencyKey: `lesson_question:${opts.messageId}`,
  });
}

/**
 * Notify: The instructor replied on a lesson → alert one enrolled student.
 * Bulk delivery = call this per enrolled student. One notification per
 * (message, student) pair so each reply notifies each student at most once.
 */
export async function notifyLessonAnswer(opts: {
  userId: string; // the enrolled student to notify
  lessonId: string;
  courseId: string;
  messageId: string;
  lessonTitle?: string;
  courseTitle?: string;
  preview: string; // short snippet of the instructor's reply
}) {
  const where = [opts.courseTitle, opts.lessonTitle].filter(Boolean).join(" › ");
  return createNotification({
    userId: opts.userId,
    type: "lesson_answer",
    category: "course",
    priority: "NORMAL",
    title: "Instructor Replied 💬",
    body: where
      ? `Your instructor replied in ${where}: "${opts.preview}"`
      : `Your instructor replied: "${opts.preview}"`,
    metadata: {
      lessonId: opts.lessonId,
      courseId: opts.courseId,
      messageId: opts.messageId,
      lessonTitle: opts.lessonTitle ?? null,
      courseTitle: opts.courseTitle ?? null,
    },
    action: { type: "deeplink", target: `/lesson/${opts.lessonId}` },
    idempotencyKey: `lesson_answer:${opts.messageId}:${opts.userId}`,
  });
}

// ═══════════════════════════════════════════════════════
// LIVE CLASS HELPERS
// ═══════════════════════════════════════════════════════

/**
 * Notify: A live class was scheduled → alert ONE enrolled student. Bulk
 * delivery = call this per enrolled student (the service loops over the course's
 * enrolled users). One notification per (class, student) pair, so scheduling the
 * same class twice (or a retry) never double-notifies a student.
 *
 * action target "/live" → the client opens the Live Classes page where the
 * student can see the class (with its countdown) and join when it starts.
 */
export async function notifyLiveClassScheduled(opts: {
  userId: string; // the enrolled student to notify
  classId: string;
  courseId: string;
  courseName?: string;
  classTitle?: string;
  instructorName?: string;
  scheduledAt?: string | null; // ISO; null = starting soon / immediate
}) {
  // Human-friendly "when": a formatted date/time, or a soft fallback.
  let when = "soon";
  if (opts.scheduledAt) {
    const d = new Date(opts.scheduledAt);
    if (!isNaN(d.getTime())) {
      when = d.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
    }
  }

  const title = (opts.classTitle || "Live Class").trim();
  const course = (opts.courseName || "").trim();
  const by = (opts.instructorName || "").trim();

  const body =
    `"${title}"` +
    (course ? ` in ${course}` : "") +
    (by ? ` by ${by}` : "") +
    ` · ${when}`;

  return createNotification({
    userId: opts.userId,
    type: "live_class_scheduled",
    category: "course",
    priority: "HIGH",
    title: "Live Class Scheduled 📹",
    body,
    metadata: {
      classId: opts.classId,
      courseId: opts.courseId,
      courseName: opts.courseName ?? null,
      classTitle: opts.classTitle ?? null,
      instructorName: opts.instructorName ?? null,
      scheduledAt: opts.scheduledAt ?? null,
    },
    action: { type: "deeplink", target: "/live" },
    // One notice per (class, student) — idempotent against re-schedule/retry.
    idempotencyKey: `live_class_scheduled:${opts.classId}:${opts.userId}`,
  });
}

/**
 * Notify: weekly coding challenge solved (medal by solve order). One per student per week.
 * Body lines: problem · week · solved date · rank and coins.
 */
export async function notifyWeeklyMedal(opts: {
  userId: string;
  weekKey: string; // "2026-W51"
  weekLabel: string; // "Week 51, 2026"
  solvedOn: string; // "16 Dec 2026"
  medalLabel: string;
  medalIcon: string;
  rank: number;
  coins: number;
  problemTitle: string;
}) {
  return createNotification({
    userId: opts.userId,
    type: "achievement",
    category: "achievement",
    priority: "NORMAL",
    title: `${opts.medalIcon} ${opts.medalLabel} · ${opts.weekLabel}`,
    body:
      `Problem: ${opts.problemTitle}\n` +
      `Weekly Coding Challenge · ${opts.weekLabel}\n` +
      `Solved on: ${opts.solvedOn}\n` +
      `Rank #${opts.rank}${opts.coins > 0 ? ` · +${opts.coins} coins` : ""}`,
    metadata: {
      badgeType: opts.medalLabel, coins: opts.coins, problemTitle: opts.problemTitle,
      weekKey: opts.weekKey, weekLabel: opts.weekLabel, solvedOn: opts.solvedOn, rank: opts.rank,
    },
    action: { type: "deeplink", target: "/achievements" },
    // Same key as the older weekly medal notice, so a week is never notified twice.
    idempotencyKey: `coding-medal:${opts.userId}:weekly:${opts.weekKey}`,
  });
}

/**
 * Notify: a Code Arena problem or a lesson coding exercise solved for the first time.
 * Body lines: problem · where · difficulty · coins. One per student per problem.
 */
export async function notifyCodingSolved(opts: {
  userId: string;
  problemId: string;
  problemTitle: string;
  where: string; // "Code Arena" or "C › Module 3 › Lesson 3"
  difficulty: string; // "Easy"
  coins: number;
}) {
  return createNotification({
    userId: opts.userId,
    type: "coins_earned",
    category: "achievement",
    priority: "NORMAL",
    title: `💻 Problem solved! +${opts.coins} coins`,
    body:
      `Problem: ${opts.problemTitle}\n` +
      `${opts.where}\n` +
      `Difficulty: ${opts.difficulty}\n` +
      `+${opts.coins} coins`,
    metadata: {
      problemId: opts.problemId, problemTitle: opts.problemTitle, where: opts.where,
      difficulty: opts.difficulty, coins: opts.coins,
    },
    action: { type: "deeplink", target: "/coins" },
    // Same key the old Code Arena coin notice used, so a problem is never notified twice.
    idempotencyKey: `coins_earned:coding:${opts.userId}:${opts.problemId}`,
  });
}
