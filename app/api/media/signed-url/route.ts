import { NextRequest } from "next/server";
import { getSignedFileUrlFromUrl, getS3KeyFromUrl } from "@/app/lib/s3";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { prisma } from "@/app/lib/prisma";
import { activeCourseIds } from "@/app/lib/access";
import { logger } from "@/app/lib/logger";
import type { Prisma } from "@prisma/client";

/** Files that are not paid course content (profile photos, the home page demo video). */
const OPEN_PREFIXES = ["avatars/", "site/"];

/**
 * May this user open this file? Admins: always. Students: only files of a
 * lesson or study material in a course they bought (or a free lesson / a
 * module that has a free lesson, for previews). Unknown files: no.
 */
async function canOpen(userId: string, role: string | undefined, key: string): Promise<boolean> {
  if (role === "admin" || role === "super-admin") return true;
  if (OPEN_PREFIXES.some((p) => key.startsWith(p))) return true;

  // Stored URLs may hold the key as-is or URL-encoded.
  const variants = Array.from(new Set([key, encodeURI(key)]));
  const urlMatch = (field: "videoUrl" | "pptUrl" | "quizPdfUrl" | "exercisePdfUrl"): Prisma.LessonWhereInput[] =>
    variants.map((v) => ({ [field]: { contains: v } }) as Prisma.LessonWhereInput);

  const [lessons, materials] = await Promise.all([
    prisma.lesson.findMany({
      where: { OR: [...urlMatch("videoUrl"), ...urlMatch("pptUrl"), ...urlMatch("quizPdfUrl"), ...urlMatch("exercisePdfUrl")] },
      select: { isFree: true, module: { select: { courseId: true } } },
      take: 20,
    }),
    prisma.moduleMaterial.findMany({
      where: { OR: variants.map((v) => ({ fileUrl: { contains: v } })) },
      select: { module: { select: { courseId: true, lessons: { where: { isFree: true }, select: { id: true }, take: 1 } } } },
      take: 20,
    }),
  ]);

  if (lessons.length === 0 && materials.length === 0) return false;
  // Free previews.
  if (lessons.some((l) => l.isFree)) return true;
  if (materials.some((m) => m.module.lessons.length > 0)) return true;

  const owned = new Set(await activeCourseIds(userId));
  return [...lessons.map((l) => l.module.courseId), ...materials.map((m) => m.module.courseId)].some((c) => owned.has(c));
}

/**
 * POST /api/media/signed-url  body: { url }
 * A short-lived (15 min) link for a private file, only if the user may open it
 * (see canOpen). Used by the apps' PDF/PPT viewers, Codo sources, downloads
 * and the admin course editor previews.
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    const { url } = await req.json();

    if (!url?.trim()) {
      return apiError(400, "URL is required.");
    }

    const s3Key = getS3KeyFromUrl(url);
    if (!s3Key) {
      return apiError(400, "Invalid S3 URL.");
    }

    if (!(await canOpen(user!.userId, user!.role, s3Key))) {
      logger.warn("signed-url", "denied", { userId: user!.userId, key: s3Key });
      return apiError(403, "You don't have access to this file.");
    }

    const signedUrl = await getSignedFileUrlFromUrl(url, 900); // 15 minutes

    return apiSuccess({ signedUrl });
  } catch (err) {
    console.error("Signed URL error:", err);
    return apiError(500, "Failed to generate signed URL.");
  }
}
