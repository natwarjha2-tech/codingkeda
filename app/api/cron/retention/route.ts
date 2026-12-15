import { NextRequest } from "next/server";
import { timingSafeEqual } from "crypto";
import { prisma } from "@/app/lib/prisma";
import { apiSuccess, apiError } from "@/app/lib/response";
import { logger } from "@/app/lib/logger";
import { deleteRecordingMedia } from "@/app/lib/live/recording-hls";

/**
 * GET or POST /api/cron/retention
 *
 * Deletes data that has outlived the periods promised in the Privacy Policy (section 5).
 * Run it once a day from the same scheduler as the other cron jobs, with the CRON_SECRET.
 *
 * SAFETY: it only COUNTS rows (a "dry run") unless the server has RETENTION_ENABLED=true.
 * Look at a few days of dry-run counts first, then switch it on.
 *
 * What it removes, each by a fixed age cutoff (nothing else is touched):
 *   - one-time login codes (EmailOtp)            expired more than 1 day ago
 *   - password-reset links (PasswordReset)       expired more than 1 day ago
 *   - enrol tokens (EnrollToken)                 expired more than 7 days ago
 *   - free demo-class bookings                   created more than 12 months ago
 *   - device sign-in history (StudentDeviceEvent) older than 13 months
 *   - the copy of a reported chat message (ChatReport.snapshotText) older than 90 days (emptied, not deleted)
 *
 *   - live-class recordings                      30 days after the course's batch end date
 *                                                (Course.batchEndsAt; no date = kept)
 */

const CRON_SECRET = process.env.CRON_SECRET || "";
const DAY_MS = 24 * 60 * 60 * 1000;
const RECORDING_DAYS_AFTER_BATCH = 30;
const CHAT_REPORT_SNAPSHOT_DAYS = 90;

function isAuthorized(req: NextRequest): boolean {
  if (!CRON_SECRET) return process.env.NODE_ENV !== "production";
  const raw = req.headers.get("x-cron-secret") || req.headers.get("authorization") || "";
  const got = raw.startsWith("Bearer ") ? raw.slice(7) : raw;
  const a = Buffer.from(got);
  const b = Buffer.from(CRON_SECRET);
  return a.length === b.length && timingSafeEqual(a, b);
}

const ago = (now: Date, days: number) => new Date(now.getTime() - days * DAY_MS);

async function run() {
  const now = new Date();
  const enabled = process.env.RETENTION_ENABLED === "true";

  const rules = [
    {
      name: "emailOtp",
      where: { expiresAt: { lt: ago(now, 1) } },
      count: (w: object) => prisma.emailOtp.count({ where: w }),
      remove: (w: object) => prisma.emailOtp.deleteMany({ where: w }),
    },
    {
      name: "passwordReset",
      where: { expiresAt: { lt: ago(now, 1) } },
      count: (w: object) => prisma.passwordReset.count({ where: w }),
      remove: (w: object) => prisma.passwordReset.deleteMany({ where: w }),
    },
    {
      name: "enrollToken",
      where: { expiresAt: { lt: ago(now, 7) } },
      count: (w: object) => prisma.enrollToken.count({ where: w }),
      remove: (w: object) => prisma.enrollToken.deleteMany({ where: w }),
    },
    {
      name: "liveClassDemoRegistration",
      where: { createdAt: { lt: ago(now, 365) } },
      count: (w: object) => prisma.liveClassDemoRegistration.count({ where: w }),
      remove: (w: object) => prisma.liveClassDemoRegistration.deleteMany({ where: w }),
    },
    {
      name: "studentDeviceEvent",
      where: { createdAt: { lt: ago(now, 395) } },
      count: (w: object) => prisma.studentDeviceEvent.count({ where: w }),
      remove: (w: object) => prisma.studentDeviceEvent.deleteMany({ where: w }),
    },
    {
      // Only the COPY of the reported message is emptied; the report itself (who, why, what support did) stays.
      name: "chatReportSnapshot",
      where: { snapshotText: { not: null }, createdAt: { lt: ago(now, CHAT_REPORT_SNAPSHOT_DAYS) } },
      count: (w: object) => prisma.chatReport.count({ where: w }),
      remove: (w: object) => prisma.chatReport.updateMany({ where: w, data: { snapshotText: null } }),
    },
  ];

  const result: Record<string, number> = {};

  // Live-class recordings: deleted 30 days after the course batch ends (Course.batchEndsAt).
  // Courses with no batch end date keep their recordings. Files go through the same helper
  // the teacher's "Delete recording" button uses; the row is then marked "deleted".
  try {
    const courses = await prisma.course.findMany({
      where: { batchEndsAt: { lt: ago(now, RECORDING_DAYS_AFTER_BATCH) } },
      select: { id: true },
    });
    const classes = courses.length
      ? await prisma.liveClass.findMany({ where: { courseId: { in: courses.map((c) => c.id) } }, select: { id: true } })
      : [];
    const due = classes.length
      ? await prisma.liveRecording.findMany({
          where: { liveClassId: { in: classes.map((c) => c.id) }, status: { not: "deleted" } },
          select: { id: true, s3Key: true },
          take: 50, // a few per run keeps each run short; the rest go next day
        })
      : [];
    if (!enabled) {
      result.liveRecording = due.length;
    } else {
      let n = 0;
      for (const rec of due) {
        const media = await deleteRecordingMedia({ id: rec.id, s3Key: rec.s3Key });
        if (!media.ok) continue; // try again tomorrow
        await prisma.liveRecording.update({ where: { id: rec.id }, data: { status: "deleted" } });
        n++;
      }
      result.liveRecording = n;
    }
  } catch (err) {
    result.liveRecording = -1;
    logger.error("retention", "rule_failed", { rule: "liveRecording", error: err instanceof Error ? err.message : "Unknown" });
  }

  for (const rule of rules) {
    try {
      result[rule.name] = enabled ? (await rule.remove(rule.where)).count : await rule.count(rule.where);
    } catch (err) {
      result[rule.name] = -1; // -1 = this rule failed; the others still ran
      logger.error("retention", "rule_failed", { rule: rule.name, error: err instanceof Error ? err.message : "Unknown" });
    }
  }

  logger.info("retention", enabled ? "deleted" : "dry_run", result);
  return apiSuccess({ mode: enabled ? "deleted" : "dry_run", rows: result });
}

export async function GET(req: NextRequest) {
  if (!isAuthorized(req)) return apiError(401, "Unauthorized.");
  return run();
}

export async function POST(req: NextRequest) {
  if (!isAuthorized(req)) return apiError(401, "Unauthorized.");
  return run();
}
