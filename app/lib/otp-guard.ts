/**
 * Protection for the email login code (/api/auth/send-otp and /api/auth/verify-otp),
 * the same idea as the parent-verification codes:
 *  - a limit on how many codes can be sent to one email and from one network,
 *  - a limit on wrong guesses: after MAX_WRONG wrong codes the code stops working
 *    and a new one must be requested,
 *  - codes made with a secure random generator.
 *
 * In-memory: exact on the EC2 server (one PM2 process), see app/lib/rate-limit.ts.
 */
import { randomInt } from "crypto";
import type { NextRequest } from "next/server";
import { createRateLimiter } from "@/app/lib/rate-limit";

const WINDOW_MS = 15 * 60_000;
export const MAX_WRONG = 5;

/** Codes sent: per email, and per network (IP). */
export const sendEmailLimiter = createRateLimiter({ windowMs: WINDOW_MS, max: 5 });
export const sendIpLimiter = createRateLimiter({ windowMs: WINDOW_MS, max: 20 });
/** Code checks per network (IP), right or wrong. */
export const verifyIpLimiter = createRateLimiter({ windowMs: WINDOW_MS, max: 30 });

const wrongTries = new Map<string, { count: number; resetAt: number }>();

/** A secure 6-digit code. */
export function newOtp(): string {
  return String(randomInt(100000, 1000000));
}

export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** True when this email has used up its wrong guesses (until a new code is sent or 15 minutes pass). */
export function otpLocked(email: string): boolean {
  const e = wrongTries.get(email);
  if (!e) return false;
  if (Date.now() > e.resetAt) {
    wrongTries.delete(email);
    return false;
  }
  return e.count >= MAX_WRONG;
}

/** Count a wrong code. Returns true when this was the last allowed try. */
export function recordWrongOtp(email: string): boolean {
  const now = Date.now();
  const e = wrongTries.get(email);
  if (!e || now > e.resetAt) {
    wrongTries.set(email, { count: 1, resetAt: now + WINDOW_MS });
    return MAX_WRONG <= 1;
  }
  e.count++;
  return e.count >= MAX_WRONG;
}

/** Clear the wrong-guess count (after a correct code, or when a new code is sent). */
export function clearWrongOtp(email: string): void {
  wrongTries.delete(email);
}
