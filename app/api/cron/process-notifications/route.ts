import { NextRequest } from "next/server";
import { apiSuccess, apiError } from "@/app/lib/response";
import { timingSafeEqual } from "crypto";

/**
 * GET/POST /api/cron/process-notifications
 *
 * Phone push notifications are turned off (22 Dec 2026): CodingKida only uses in-app
 * notifications, which students see when they open the app. Nothing is queued for push
 * any more, so this job has nothing to do. It never touches the database (Neon can
 * sleep), and it still answers so the server's scheduled call doesn't log errors
 * until that schedule is removed.
 *
 * Security: CRON_SECRET header (x-cron-secret or Authorization: Bearer), as before.
 */

const CRON_SECRET = process.env.CRON_SECRET || "";

function isAuthorized(req: NextRequest): boolean {
  // No secret = open only on a local dev machine; on the live site the job is refused.
  if (!CRON_SECRET) return process.env.NODE_ENV !== "production";
  const raw = req.headers.get("x-cron-secret") || req.headers.get("authorization") || "";
  const got = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
  const a = Buffer.from(got);
  const b = Buffer.from(CRON_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}

const done = () => apiSuccess({ processed: 0, message: "Push notifications are turned off. In-app notifications only." });

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return apiError(401, "Unauthorized.");
  return done();
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return apiError(401, "Unauthorized.");
  return done();
}
