import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { apiSuccess, apiError } from "@/app/lib/response";
import { syncStudentOnEnroll } from "@/app/lib/sync-student";
import { notifyCourseEnrolled, notifyCustom, notifyPaymentFailed } from "@/app/lib/notification";
import { isSparkPlan } from "@/app/lib/sparks";
import { creditSparkPurchase } from "@/app/services/sparks.service";
import { rewardReferrerOnFirstPurchase } from "@/app/lib/referral";
import { logger } from "@/app/lib/logger";
import { grantPlanAccess, zenAlphaCourses } from "@/app/services/plan-access.service";
import crypto from "crypto";

/**
 * POST /api/payment/webhook
 * Handle Razorpay webhook for payment status updates.
 * Signature verification required (no auth â€” Razorpay calls this directly).
 * Hard-fails if RAZORPAY_WEBHOOK_SECRET is not configured.
 */
export async function POST(req: NextRequest) {
  try {
    // Hard-fail if webhook secret is not configured â€” prevents signature bypass
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret || webhookSecret.trim().length === 0) {
      logger.error("payment-webhook", "secret_not_configured", {});
      return apiError(503, "Payment webhook is not configured.");
    }

    // Razorpay signs the EXACT bytes it sends. Verify on the raw text, never on
    // re-serialised JSON: Razorpay escapes non-ASCII (e.g. "⚡" in the Codo
    // Sparks order notes) as \uXXXX, so JSON.stringify(parsed) would not match.
    const rawBody = await req.text();
    const signature = req.headers.get("x-razorpay-signature");
    if (!signature) {
      logger.warn("payment-webhook", "missing_signature", {});
      return apiError(400, "Signature verification failed.");
    }

    // Verify webhook signature using timing-safe comparison (lengths first:
    // timingSafeEqual throws on unequal lengths).
    const expectedSignature = crypto.createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    const got = Buffer.from(signature);
    const want = Buffer.from(expectedSignature);
    if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) {
      logger.warn("payment-webhook", "signature_mismatch", {});
      return apiError(401, "Signature verification failed.");
    }

    let body;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return apiError(400, "Invalid webhook payload.");
    }

    const event = body.event;
    const paymentData = body.payload?.payment?.entity;
    if (!event || !paymentData) return apiError(400, "Invalid webhook payload.");

    const razorpayOrderId = paymentData.order_id;
    const razorpayPaymentId = paymentData.id;

    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId },
      include: { course: true, user: true },
    });
    if (!payment) return apiError(404, "Payment record not found.");

    if ((event === "payment.authorized" || event === "payment.captured") && isSparkPlan(payment.plan)) {
      // Codo Sparks pack: add sparks only (no course, no enrollment, no referral
      // reward). creditSparkPurchase is safe if both Razorpay events arrive.
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "success", razorpayPaymentId } });
      const added = await creditSparkPurchase({ id: payment.id, userId: payment.userId, plan: payment.plan });
      if (added > 0) {
        logger.success("payment-webhook", "sparks_credited", { userId: payment.userId, sparks: added, paymentId: razorpayPaymentId });
        notifyCustom({
          userId: payment.userId,
          title: `⚡ ${added} Codo Sparks added!`,
          body: "Thank you! Your Codo Sparks are ready. Ask Codo anything about coding.",
          idempotencyKey: `sparks_purchase:${payment.id}`,
        }).catch(() => {});
      }
      return apiSuccess({ message: "Payment verified and sparks added." });
    }

    if (event === "payment.authorized" || event === "payment.captured") {
      // Razorpay sends authorized and captured for one payment; grant only once.
      const alreadyDone = payment.status === "success";
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "success", razorpayPaymentId } });

      const isBundle = payment.plan === "zenalpha" || !payment.courseId;
      const bundle = isBundle ? await zenAlphaCourses() : [];
      const grantIds = isBundle ? bundle.map((c) => c.id) : [payment.courseId as string];
      const notifyCourseId = payment.courseId ?? grantIds[0] ?? "";
      const notifyTitle = payment.course?.title ?? "ZenAlpha";

      if (!alreadyDone) {
        await grantPlanAccess(payment.userId, grantIds, isBundle ? "zenalpha" : payment.plan === "live" ? "live" : "course");
      }

      // Consume the discount that was applied to this payment (if any), so it
      // can't be reused. Non-blocking â€” never fail enrollment over this.
      if (payment.discountId) {
        try {
          await prisma.userDiscount.updateMany({
            where: { id: payment.discountId, userId: payment.userId, consumed: false },
            data: { consumed: true, paymentId: payment.id, consumedAt: new Date() },
          });
        } catch {
          /* discount consumption failure must not block enrollment */
        }
      }

      await syncStudentOnEnroll(payment.userId);
      logger.success("payment-webhook", "enrollment_complete", { userId: payment.userId, courseId: notifyCourseId, paymentId: razorpayPaymentId });

      // Referral: if THIS buyer was referred, pay the referrer now (their first
      // purchase). Idempotent + non-blocking â€” never fails enrollment.
      rewardReferrerOnFirstPurchase(payment.userId).catch(() => {});

      // Notification: course enrolled successfully (non-blocking, idempotent)
      notifyCourseEnrolled({
        userId: payment.userId,
        courseId: notifyCourseId,
        courseName: notifyTitle,
        paymentId: razorpayPaymentId,
      }).catch(() => {});

      return apiSuccess({ message: "Payment verified and user enrolled." });
    }

    if (event === "payment.failed") {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "failed", razorpayPaymentId } });
      logger.error("payment-webhook", "payment_failed", { orderId: razorpayOrderId, paymentId: razorpayPaymentId });

      // Notification: payment failed (non-blocking, idempotent)
      notifyPaymentFailed({
        userId: payment.userId,
        courseId: payment.courseId ?? "",
        courseName: payment.course?.title ?? (isSparkPlan(payment.plan) ? "Codo Sparks" : "ZenAlpha"),
        orderId: razorpayOrderId,
      }).catch(() => {});

      return apiSuccess({ message: "Payment failure recorded." });
    }

    return apiSuccess({});
  } catch (err) {
    console.error("Webhook error:", err);
    return apiError(500, "Webhook processing failed.");
  }
}
