import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { getHlsMasterUrl, getSignedFileUrlFromUrl, getSignedHlsUrl } from "@/app/lib/s3";
import { requireAdmin } from "@/app/lib/middleware";

/**
 * GET /api/media/:id/hls
 *
 * Returns HLS streaming info for a video.
 * - If HLS is ready: returns master playlist URL (signed or unsigned)
 * - If still processing: returns status so client can poll
 * - Falls back gracefully to original MP4 URL if HLS not available
 *
 * URLs are always built from the current env (bucket / CloudFront domain), never
 * from the stored media.hlsMasterUrl / s3Url, so moving the bucket or CloudFront
 * needs no database rewrite. HLS output always lives under hls/<mediaId>/.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Admin only. Students play through /api/lessons/[id]/web-hls and /hls-auth,
    // which check the course purchase.
    const { error } = requireAdmin(req);
    if (error) return error;

    const media = await prisma.media.findUnique({
      where: { id, isActive: true },
      select: {
        id: true,
        type: true,
        hlsStatus: true,
        hlsMasterUrl: true,
        hlsQualities: true,
        s3Url: true,
      },
    });

    if (!media) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (media.type !== "VIDEO") {
      return NextResponse.json({ error: "Not a video" }, { status: 400 });
    }

    // HLS is ready (the processor sets hlsMasterUrl only when HLS was produced).
    if (media.hlsStatus === "ready" && media.hlsMasterUrl) {
      const useSigned = req.nextUrl.searchParams.get("signed") === "true";
      const masterKey = `hls/${media.id}/master.m3u8`;
      const masterUrl = useSigned
        ? await getSignedHlsUrl(masterKey, 3600)
        : getHlsMasterUrl(`hls/${media.id}`);

      return NextResponse.json({
        success: true,
        hlsReady: true,
        masterUrl,
        qualities: media.hlsQualities,
        status: "ready",
      });
    }

    // HLS not ready yet — return status + a signed fallback to the original file.
    let fallbackUrl: string | null = null;
    if (media.s3Url) {
      try {
        fallbackUrl = await getSignedFileUrlFromUrl(media.s3Url, 3600);
      } catch {
        fallbackUrl = null;
      }
    }

    return NextResponse.json({
      success: true,
      hlsReady: false,
      masterUrl: null,
      qualities: [],
      status: media.hlsStatus || "none",
      fallbackUrl, // client can play MP4 while HLS is being processed
    });
  } catch (error) {
    console.error("HLS info error:", error);
    return NextResponse.json({ error: "Failed to get HLS info" }, { status: 500 });
  }
}
