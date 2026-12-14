import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { isActiveEnrollment } from "@/app/lib/access";
import { extractUser } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { getSignedFileUrlFromUrl, getS3KeyFromUrl, isCloudFrontConfigured, getHlsMasterUrl } from "@/app/lib/s3";
import { checkStudentDevice } from "@/app/services/student-device.service";
import { checkParentConsent } from "@/app/services/parent-consent.service";

/**
 * GET /api/lessons/[id]/play
 *
 * "Sign on play" — returns the signed, ready-to-stream data for a SINGLE lesson,
 * generated only when the user actually opens that lesson. This replaces the old
 * behaviour where GET /api/courses/[id]?signed=true signed EVERY lesson (and each
 * of its qualities) in a course upfront — which, for large courses, meant
 * hundreds of signing operations + DB lookups on a single course open.
 *
 * Access: the user must be enrolled in the lesson's course OR the lesson must be
 * free. Locked lessons return empty URLs (never a signed URL).
 *
 * Response shape mirrors exactly what the video players already consume from the
 * course-detail response, so the clients can drop this in with minimal change:
 *   { success, lesson: { id, title, notes, videoUrl, mediaId, hlsMasterUrl,
 *                        hlsStatus, hlsQualities, qualityUrls, isFree } }
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: lessonId } = await params;
    if (!lessonId) return apiError(400, "Lesson id is required.");

    const lesson = await prisma.lesson.findUnique({
      where: { id: lessonId },
      select: {
        id: true,
        title: true,
        notes: true,
        videoUrl: true,
        isFree: true,
        module: { select: { courseId: true } },
      },
    });
    if (!lesson) return apiError(404, "Lesson not found.");

    const courseId = lesson.module?.courseId;
    const authUser = extractUser(req);
    // Device limit: a replaced/unlinked device can't play lessons.
    const deviceError = await checkStudentDevice(authUser);
    if (deviceError) return deviceError;
    // Students under 18 need a verified parent (after the grace period).
    const consentError = await checkParentConsent(authUser);
    if (consentError) return consentError;
    const s3KeyRaw = lesson.videoUrl ? getS3KeyFromUrl(lesson.videoUrl) : null;

    // Fire the two INDEPENDENT follow-up queries in PARALLEL — both only depend
    // on the lesson we already have, not on each other:
    //   • enrollment  → access check
    //   • media       → HLS/quality info
    // Running them together (instead of sequentially) saves one DB round-trip,
    // which matters on the first/cold request. We fetch media here even if the
    // lesson turns out locked (one extra lightweight read) to keep this a single
    // parallel step; its result is simply unused when access is denied.
    const [enrollment, media] = await Promise.all([
      authUser && courseId
        ? prisma.enrollment.findUnique({
            where: { userId_courseId: { userId: authUser.userId, courseId } },
            select: { id: true, expiresAt: true },
          })
        : Promise.resolve(null),
      s3KeyRaw
        ? prisma.media.findFirst({
            where: { s3Key: s3KeyRaw, isActive: true },
            select: { id: true, hlsStatus: true, hlsQualities: true, hlsS3Prefix: true, hlsMasterUrl: true },
          })
        : Promise.resolve(null),
    ]);

    const isEnrolled = isActiveEnrollment(enrollment);
    const canAccess = isEnrolled || lesson.isFree;
    if (!canAccess) {
      // Locked — no playable URL (client shows the paywall).
      return apiSuccess({
        lesson: {
          id: lesson.id,
          title: lesson.title,
          notes: "",
          videoUrl: "",
          mediaId: null,
          hlsMasterUrl: null,
          hlsStatus: "none",
          hlsQualities: [] as string[],
          qualityUrls: {} as Record<string, string>,
          isFree: lesson.isFree,
          locked: true,
        },
      });
    }

    // HLS / quality info from the Media row we already fetched above (parallel).
    let mediaId: string | null = null;
    let hlsStatus = "none";
    let hlsQualities: string[] = [];
    let hlsMasterUrl: string | null = null;
    const qualityUrls: Record<string, string> = {};

    // Sign the original video URL (skip if already signed). Presigning is a
    // local HMAC op (~1ms) — collect all signing promises and await them in one
    // parallel batch rather than sequentially.
    // HLS-only clients (website, updated apps send ?hlsOnly=1): when the HLS
    // stream is ready, send NO MP4 links at all, so there's no whole-file link to
    // save. Older installed apps don't send the flag and keep getting MP4.
    const hlsOnly = req.nextUrl.searchParams.get("hlsOnly") === "1"
      && media?.hlsStatus === "ready" && isCloudFrontConfigured();
    const alreadySigned = lesson.videoUrl?.includes("X-Amz-Signature");
    const signUrls: Promise<void>[] = [];
    let signedVideoUrl = hlsOnly ? "" : lesson.videoUrl;
    if (!hlsOnly && !alreadySigned && s3KeyRaw) {
      signUrls.push(
        getSignedFileUrlFromUrl(lesson.videoUrl).then((u) => { signedVideoUrl = u; })
      );
    }

    if (media) {
      mediaId = media.id;
      hlsStatus = media.hlsStatus || "none";
      hlsQualities = media.hlsQualities || [];
      // HLS master URL: only advertise HLS when it's actually ready AND
      // CloudFront is configured (segments are gated by CloudFront signed
      // cookies the client fetches separately from /hls-auth). When CF isn't
      // configured (e.g. local dev), we leave hlsMasterUrl null so the client
      // falls back to the S3-presigned MP4 qualityUrls below. Always build the
      // URL from the current CLOUDFRONT_DOMAIN (not the stored media.hlsMasterUrl),
      // so a CloudFront change (e.g. moving AWS accounts) needs no DB rewrite.
      if (isCloudFrontConfigured() && media.hlsStatus === "ready") {
        hlsMasterUrl = getHlsMasterUrl(`hls/${media.id}`);
      }
      if (!hlsOnly && media.hlsStatus === "ready" && media.hlsS3Prefix && hlsQualities.length > 0) {
        for (const q of hlsQualities) {
          const qKey = `${media.hlsS3Prefix}/${q}.mp4`;
          signUrls.push(
            getSignedFileUrlFromUrl(
              `https://${process.env.AWS_S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${qKey}`,
              3600
            ).then((u) => { qualityUrls[q] = u; })
          );
        }
      }
    }
    // Resolve the original-video + all quality signings together.
    if (signUrls.length) await Promise.all(signUrls);

    return apiSuccess({
      lesson: {
        id: lesson.id,
        title: lesson.title,
        notes: lesson.notes,
        videoUrl: signedVideoUrl,
        mediaId,
        hlsMasterUrl,
        hlsStatus,
        hlsQualities,
        qualityUrls,
        isFree: lesson.isFree,
        locked: false,
      },
    });
  } catch (err) {
    console.error("Lesson play error:", err);
    return apiError(500, "Internal server error.");
  }
}
