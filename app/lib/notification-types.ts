/**
 * CodingKida — Notification Type Registry
 * 
 * Centralized constants for notification types, categories, and priorities.
 * Adding a new notification type = add constant here + create helper in notification.ts.
 * Core system never needs modification for new types.
 */

// ═══════════════════════════════════════════════════════
// NOTIFICATION TYPES (extensible — add new types here)
// ═══════════════════════════════════════════════════════

export const NOTIF_TYPES = {
  COURSE_ENROLLED: "course_enrolled",
  PAYMENT_FAILED: "payment_failed",
  NEW_COURSE: "new_course",
  ACHIEVEMENT: "achievement",
  WEEKLY_STREAK: "weekly_streak",
  LEADERBOARD_WINNER: "leaderboard_winner",
  APP_UPDATE: "app_update",
  CUSTOM: "custom",
  // ── Added events ──
  COINS_EARNED: "coins_earned",         // #10
  COINS_SPENT: "coins_spent",           // #11
  BADGE_LOST: "badge_lost",             // #13 (rank dropped, achievement changed)
  PASSWORD_CHANGED: "password_changed", // #14
  NEW_HOMEWORK: "new_homework",         // #15 (legacy: Homework was removed; kept so old notifications still read)
  COUPON_REDEEMED: "coupon_redeemed",   // #18
  WELCOME: "welcome",                   // #19
  DOWNLOAD_EXPIRING: "download_expiring", // #17 (mobile client-side local)
  // ── Lesson Q&A chat ──
  LESSON_QUESTION: "lesson_question",   // student asked a doubt → notify course instructor
  LESSON_ANSWER: "lesson_answer",       // instructor replied → notify enrolled students
  // ── Live class ──
  LIVE_CLASS_SCHEDULED: "live_class_scheduled", // host scheduled a class → notify enrolled students
  // ── Final test ──
  CERTIFICATE_EARNED: "certificate_earned", // passed the final test → certificate ready
  // ── Admin video quality processing ──
  VIDEO_PROCESSED: "video_processed",   // qualities generated → notify the admin who uploaded
  VIDEO_PROCESS_FAILED: "video_process_failed", // encoding failed → notify the admin
  // ── Admin lesson content pipeline (video + quiz + exercise, one combined notice) ──
  LESSON_CONTENT_READY: "lesson_content_ready",   // all parts settled OK → notify the admin
  LESSON_CONTENT_FAILED: "lesson_content_failed", // one or more parts failed → notify the admin
} as const;

export type NotifType = (typeof NOTIF_TYPES)[keyof typeof NOTIF_TYPES];

/**
 * Types the Android/iOS app neither pushes nor lists. The app sells nothing (Google Play launch
 * without in-app payment), so notices about payments, offers and coin discounts, and the generic
 * "custom" notices (referral and Codo Sparks purchase), must not appear there. They are still saved
 * and stay visible on the website and the desktop app. Same rule for every user of the app.
 */
export const MOBILE_HIDDEN_TYPES: readonly NotifType[] = [
  NOTIF_TYPES.PAYMENT_FAILED,
  NOTIF_TYPES.COUPON_REDEEMED,
  NOTIF_TYPES.COINS_SPENT,
  NOTIF_TYPES.CUSTOM,
];

/** Keep only values that are real notification types (ignores anything else a client sends). */
export function knownNotifTypes(values: unknown): NotifType[] {
  if (!Array.isArray(values)) return [];
  const all = Object.values(NOTIF_TYPES) as string[];
  return values.filter((v): v is NotifType => typeof v === "string" && all.includes(v));
}

// ═══════════════════════════════════════════════════════
// NOTIFICATION CATEGORIES
// ═══════════════════════════════════════════════════════

export const NOTIF_CATEGORIES = {
  PAYMENT: "payment",
  COURSE: "course",
  ACHIEVEMENT: "achievement",
  SYSTEM: "system",
  ANNOUNCEMENT: "announcement",
} as const;

export type NotifCategory = (typeof NOTIF_CATEGORIES)[keyof typeof NOTIF_CATEGORIES];

// ═══════════════════════════════════════════════════════
// NOTIFICATION PRIORITIES
// ═══════════════════════════════════════════════════════

export const NOTIF_PRIORITIES = {
  LOW: "LOW",
  NORMAL: "NORMAL",
  HIGH: "HIGH",
  CRITICAL: "CRITICAL",
} as const;

export type NotifPriority = (typeof NOTIF_PRIORITIES)[keyof typeof NOTIF_PRIORITIES];

// ═══════════════════════════════════════════════════════
// NOTIFICATION ACTION TYPES (deep-link targets)
// ═══════════════════════════════════════════════════════

export interface NotifAction {
  type: "deeplink" | "external" | "update";
  target: string; // "/courses/xxx", "/achievements", "https://...", "restart"
}

// ═══════════════════════════════════════════════════════
// CREATE NOTIFICATION INPUT
// ═══════════════════════════════════════════════════════

export interface CreateNotificationInput {
  userId: string;
  type: NotifType;
  category: NotifCategory;
  priority?: NotifPriority;
  title: string;
  body: string;
  metadata?: Record<string, unknown>;
  action?: NotifAction;
  idempotencyKey: string;
  expiresAt?: Date;
}
