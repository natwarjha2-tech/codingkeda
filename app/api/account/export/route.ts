import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiError } from "@/app/lib/response";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { logger } from "@/app/lib/logger";

// 3 downloads per hour per account (each one reads many tables).
const limiter = createRateLimiter({ windowMs: 60 * 60_000, max: 3 });

// Most rows we return per table, so one download can't become a huge database read.
const MAX_ROWS = 5000;

/**
 * GET /api/account/export
 * The signed-in person downloads the personal data CodingKida holds about them as a JSON file
 * (DPDP Act: right to access). Only the caller's own rows are read. Never included: the password
 * hash, Google ID and anything about other students.
 * Guests can't use it (blocked for /api/account in middleware.ts), and it works even while a
 * parent check is pending, because access to your own data must not depend on it.
 */
export async function GET(req: NextRequest) {
  const { error, user } = requireAuth(req);
  if (error) return error;
  const userId = user!.userId;

  if (!limiter.check(userId)) return apiError(429, "You can download your data 3 times an hour. Please try again later.");

  try {
    const take = MAX_ROWS;
    const [
      account, student, enrollments, progress, payments, quizAttempts, exerciseSubmissions,
      weeklyStreakAttempts, coins, coinTransactions, certificates, notifications, chatMessages, consentEvents,
      practiceSubmissions,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true, name: true, role: true, avatarUrl: true, referralCode: true, createdAt: true },
      }),
      prisma.student.findUnique({ where: { userId } }),
      prisma.enrollment.findMany({ where: { userId }, take }),
      prisma.progress.findMany({ where: { userId }, take }),
      prisma.payment.findMany({ where: { userId }, take }),
      prisma.quizAttempt.findMany({ where: { userId }, take }),
      prisma.exerciseSubmission.findMany({ where: { userId }, take }),
      prisma.weeklyStreakAttempt.findMany({ where: { userId }, take }),
      prisma.userCoins.findUnique({ where: { userId } }),
      prisma.coinTransaction.findMany({ where: { userId }, take }),
      prisma.certificate.findMany({ where: { userId }, take }),
      prisma.notification.findMany({ where: { userId }, take }),
      prisma.lessonChatMessage.findMany({ where: { senderId: userId }, take }),
      prisma.consentEvent.findMany({ where: { userId }, orderBy: { createdAt: "asc" }, take }),
      prisma.practiceSubmission.findMany({ where: { userId }, take }),
    ]);

    const body = {
      exportedAt: new Date().toISOString(),
      note: "This file holds the personal data CodingKida stores about this account. Passwords are never included.",
      account,
      studentProfile: student,
      enrollments,
      progress,
      payments,
      quizAttempts,
      exerciseSubmissions,
      codeArenaAndWeeklySubmissions: practiceSubmissions,
      weeklyStreakAttempts,
      coins,
      coinTransactions,
      certificates,
      notifications,
      lessonChatMessages: chatMessages,
      consentRecords: consentEvents,
    };

    logger.info("account-export", "downloaded", { userId });
    return new NextResponse(JSON.stringify(body, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": 'attachment; filename="codingkida-my-data.json"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    logger.error("account-export", "failed", { userId, error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Could not prepare your data. Please try again.");
  }
}
