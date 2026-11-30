import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { logger } from "@/app/lib/logger";
import { istRangeUtc } from "@/app/lib/ist";

/** Offline video downloads allowed per student per day (IST calendar day). */
const DAILY_DOWNLOAD_LIMIT = 3;
const PLATFORMS = new Set(["web", "desktop", "mobile"]);

function todayIst(): string {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

async function usedToday(userId: string): Promise<number> {
  const day = todayIst();
  const { startUtc, endUtc } = istRangeUtc(day, day);
  return prisma.contentDownload.count({ where: { userId, createdAt: { gte: startUtc, lt: endUtc } } });
}

/**
 * GET /api/downloads/claim — how many offline downloads are left today.
 * { limit, used, left }
 */
export async function GET(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const used = await usedToday(user!.userId);
    return apiSuccess({ limit: DAILY_DOWNLOAD_LIMIT, used, left: Math.max(0, DAILY_DOWNLOAD_LIMIT - used) });
  } catch (err) {
    // Table not migrated yet → don't block anyone.
    logger.warn("downloads", "usage_error", { error: err instanceof Error ? err.message : "Unknown" });
    return apiSuccess({ limit: DAILY_DOWNLOAD_LIMIT, used: 0, left: DAILY_DOWNLOAD_LIMIT });
  }
}

/**
 * POST /api/downloads/claim  body: { lessonId, platform }
 * Call BEFORE starting an offline video download. Records it and returns
 * { allowed: true, left } — or 429 when today's 3 downloads are used up.
 * Re-downloading the same lesson on the same day does not count twice.
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const body = await req.json().catch(() => ({}));
    const lessonId = String(body?.lessonId ?? "").trim();
    const platform = PLATFORMS.has(String(body?.platform)) ? String(body.platform) : "web";
    if (!lessonId) return apiError(400, "lessonId is required.");

    const userId = user!.userId;
    const day = todayIst();
    const { startUtc, endUtc } = istRangeUtc(day, day);
    try {
      const today = await prisma.contentDownload.findMany({
        where: { userId, createdAt: { gte: startUtc, lt: endUtc } },
        select: { lessonId: true },
      });
      if (today.some((d: { lessonId: string }) => d.lessonId === lessonId)) {
        return apiSuccess({ allowed: true, left: Math.max(0, DAILY_DOWNLOAD_LIMIT - today.length) });
      }
      if (today.length >= DAILY_DOWNLOAD_LIMIT) {
        logger.warn("downloads", "daily_limit_hit", { userId, lessonId, platform });
        return apiError(429, `Daily download limit reached (${DAILY_DOWNLOAD_LIMIT} videos a day). You can still watch online, or download more tomorrow.`);
      }
      await prisma.contentDownload.create({ data: { userId, lessonId, platform } });
      return apiSuccess({ allowed: true, left: DAILY_DOWNLOAD_LIMIT - today.length - 1 });
    } catch (dbErr) {
      // Table not migrated yet → allow, but log so it's visible.
      logger.warn("downloads", "claim_db_error", { error: dbErr instanceof Error ? dbErr.message : "Unknown" });
      return apiSuccess({ allowed: true, left: DAILY_DOWNLOAD_LIMIT });
    }
  } catch (err) {
    logger.error("downloads", "claim_error", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Internal server error.");
  }
}
