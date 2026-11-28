/**
 * Codo Sparks ⚡ — wallet, spending (one per Codo question), refunds, purchases.
 * Rules and prices live in app/lib/sparks.ts.
 *
 * Safety:
 *  - Every change runs in a transaction holding a per-student lock, so two
 *    questions at the same moment can't spend the same spark twice.
 *  - A purchase credits once per Payment (CodoSparkTransaction.paymentId is
 *    unique), even though Razorpay sends two webhook events per payment.
 *  - Sparks are only ever ADDED or SUBTRACTED; nothing is deleted.
 */
import type { Prisma } from "@prisma/client";
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { GUEST_SPARKS, SPARK_COST_PER_QUESTION, SPARK_DAILY_FREE, SPARK_SIGNUP_BONUS, packForPlan } from "@/app/lib/sparks";
import { isGuestRole } from "@/app/lib/guest";

type Tx = Prisma.TransactionClient;

export interface SparkStatus {
  balance: number;       // bonus + purchased sparks left
  freeLeftToday: number; // free questions left today
  dailyFree: number;     // free questions per day (0 for guests)
  canAsk: boolean;
  guest: boolean;
}

/** Calendar day in India, "YYYY-MM-DD" — free questions reset at midnight IST. */
export function istDay(d = new Date()): string {
  return new Date(d.getTime() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const lock = (tx: Tx, userId: string) => tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`codo-sparks:${userId}`}))`;

/** Wallet row, created with the welcome bonus the first time (inside a locked transaction). */
async function walletFor(tx: Tx, userId: string, guest: boolean) {
  const w = await tx.codoSparkWallet.findUnique({ where: { userId } });
  if (w) return w;
  const start = guest ? GUEST_SPARKS : SPARK_SIGNUP_BONUS;
  const created = await tx.codoSparkWallet.create({ data: { userId, balance: start } });
  await tx.codoSparkTransaction.create({
    data: { userId, type: "BONUS", sparks: start, balanceAfter: start, reason: guest ? "Guest: free questions to try Codo" : "Welcome bonus" },
  });
  return created;
}

function statusOf(w: { balance: number; freeDay: string; freeUsed: number }, guest: boolean): SparkStatus {
  const dailyFree = guest ? 0 : SPARK_DAILY_FREE;
  const freeLeftToday = Math.max(0, dailyFree - (w.freeDay === istDay() ? w.freeUsed : 0));
  return { balance: w.balance, freeLeftToday, dailyFree, canAsk: freeLeftToday > 0 || w.balance >= SPARK_COST_PER_QUESTION, guest };
}

/** Current sparks (creates the wallet with the welcome bonus on first use). */
export async function getSparkStatus(userId: string, role: string | undefined): Promise<SparkStatus> {
  const guest = isGuestRole(role);
  const w = await prisma.$transaction(async (tx) => { await lock(tx, userId); return walletFor(tx, userId, guest); });
  return statusOf(w, guest);
}

export type SpendResult =
  | { ok: true; usedFree: boolean; status: SparkStatus }
  | { ok: false; status: SparkStatus };

/**
 * Use one question: a free question first, otherwise 1 spark.
 * Returns ok:false (and changes nothing) when there's nothing left.
 */
export async function spendForQuestion(userId: string, role: string | undefined): Promise<SpendResult> {
  const guest = isGuestRole(role);
  const today = istDay();
  return prisma.$transaction(async (tx) => {
    await lock(tx, userId);
    const w = await walletFor(tx, userId, guest);
    const usedToday = w.freeDay === today ? w.freeUsed : 0;
    const dailyFree = guest ? 0 : SPARK_DAILY_FREE;

    if (usedToday < dailyFree) {
      const nw = await tx.codoSparkWallet.update({ where: { userId }, data: { freeDay: today, freeUsed: usedToday + 1 } });
      return { ok: true as const, usedFree: true, status: statusOf(nw, guest) };
    }
    if (w.balance < SPARK_COST_PER_QUESTION) return { ok: false as const, status: statusOf(w, guest) };

    const nw = await tx.codoSparkWallet.update({ where: { userId }, data: { balance: { decrement: SPARK_COST_PER_QUESTION } } });
    await tx.codoSparkTransaction.create({
      data: { userId, type: "SPENT", sparks: -SPARK_COST_PER_QUESTION, balanceAfter: nw.balance, reason: "Asked Codo a question" },
    });
    return { ok: true as const, usedFree: false, status: statusOf(nw, guest) };
  });
}

/** Give the question back when Codo couldn't answer (AI busy). */
export async function refundQuestion(userId: string, role: string | undefined, usedFree: boolean): Promise<SparkStatus | null> {
  const guest = isGuestRole(role);
  try {
    return await prisma.$transaction(async (tx) => {
      await lock(tx, userId);
      const w = await walletFor(tx, userId, guest);
      if (usedFree) {
        if (w.freeDay !== istDay() || w.freeUsed <= 0) return statusOf(w, guest);
        const nw = await tx.codoSparkWallet.update({ where: { userId }, data: { freeUsed: { decrement: 1 } } });
        return statusOf(nw, guest);
      }
      const nw = await tx.codoSparkWallet.update({ where: { userId }, data: { balance: { increment: SPARK_COST_PER_QUESTION } } });
      await tx.codoSparkTransaction.create({
        data: { userId, type: "REFUND", sparks: SPARK_COST_PER_QUESTION, balanceAfter: nw.balance, reason: "Codo was busy — spark returned" },
      });
      return statusOf(nw, guest);
    });
  } catch (err) {
    logger.error("sparks", "refund_failed", { userId, error: err instanceof Error ? err.message : "unknown" });
    return null;
  }
}

/**
 * Credit a paid spark pack. Safe to call more than once for the same payment:
 * only the first call adds sparks. Returns the sparks added (0 if already done).
 */
export async function creditSparkPurchase(payment: { id: string; userId: string; plan: string | null }): Promise<number> {
  const pack = packForPlan(payment.plan);
  if (!pack) return 0;
  return prisma.$transaction(async (tx) => {
    await lock(tx, payment.userId);
    const done = await tx.codoSparkTransaction.findUnique({ where: { paymentId: payment.id }, select: { id: true } });
    if (done) return 0;
    await walletFor(tx, payment.userId, false);
    const nw = await tx.codoSparkWallet.update({ where: { userId: payment.userId }, data: { balance: { increment: pack.sparks } } });
    await tx.codoSparkTransaction.create({
      data: {
        userId: payment.userId, type: "PURCHASE", sparks: pack.sparks, balanceAfter: nw.balance,
        reason: `Bought ${pack.sparks} sparks (₹${pack.price})`, paymentId: payment.id,
      },
    });
    return pack.sparks;
  });
}

/** Recent spark history for the student. */
export async function sparkHistory(userId: string, take = 20) {
  return prisma.codoSparkTransaction.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, type: true, sparks: true, balanceAfter: true, reason: true, createdAt: true },
  });
}
