import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { isActiveEnrollment } from "@/app/lib/access";
import { priceFor, singleBase, ownTerms, isLivePlanCourse, LIVE_TERMS } from "@/app/lib/pricing";
import { extractUser } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { getSignedFileUrlFromUrl, getS3KeyFromUrl } from "@/app/lib/s3";
import { isGuestRole } from "@/app/lib/guest";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const course = await prisma.course.findUnique({
      where: { id },
      include: {
        // Real enrolled-student count (purchasers), not reviewers.
        _count: { select: { enrollments: true } },
        modules: {
          orderBy: { order: "asc" },
          include: {
            lessons: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                title: true,
                duration: true,
                isFree: true,
                order: true,
                notes: true,
                videoUrl: true,
                pptUrl: true,
                pptContent: true,
                quizPdfUrl: true,
                exercisePdfUrl: true,
              },
            },
            materials: {
              orderBy: { order: "asc" },
              select: {
                id: true,
                title: true,
                fileUrl: true,
                fileType: true,
                fileSize: true,
                order: true,
              },
            },
          },
        },
      },
    });

    if (!course) return apiError(404, "Course not found.");

    // Check if user is enrolled + get progress (parallel — both independent)
    let isEnrolled = false;
    let accessEndsAt: string | null = null; // 3-month plans: when access ends
    let accessExpired = false; // bought before, but the 3 months are over
    let userProgress: string[] = [];

    const authUser = extractUser(req);
    // Admins/super-admins manage courses they may not have purchased, so they
    // must see study material regardless of enrollment (used by the admin panel).
    const isAdminUser = authUser?.role === "admin" || authUser?.role === "super-admin";
    if (authUser) {
      const [enrollment, progress] = await Promise.all([
        prisma.enrollment.findUnique({
          where: { userId_courseId: { userId: authUser.userId, courseId: id } },
        }),
        prisma.progress.findMany({
          where: { userId: authUser.userId, completed: true },
          select: { lessonId: true },
        }),
      ]);
      isEnrolled = isActiveEnrollment(enrollment);
      accessEndsAt = enrollment?.expiresAt ? enrollment.expiresAt.toISOString() : null;
      accessExpired = !!enrollment && !isEnrolled;
      userProgress = progress.map((p) => p.lessonId);
    }

    const signed = req.nextUrl.searchParams.get("signed") === "true";

    // Calculate overall progress
    const allLessons = course.modules.flatMap((m) => m.lessons);
    const totalLessons = allLessons.length;
    const completedCount = allLessons.filter((l) =>
      userProgress.includes(l.id)
    ).length;
    const progressPercent =
      totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

    // ── "Sign on play" ──
    // Previously, when signed=true, this route signed EVERY lesson's video AND
    // each of its qualities (720/480/360) up front — for large courses that was
    // hundreds of S3 signing calls + a Media lookup per lesson on a single
    // course open, making it slow and costly. Now we DON'T sign here: the course
    // response carries lesson metadata only (title, duration, isFree, notes),
    // and the client fetches the signed, ready-to-stream URL for a SINGLE lesson
    // on demand via GET /api/lessons/[id]/play when the user opens it.
    //
    // We still strip video/notes URLs from LOCKED lessons (not enrolled + not
    // free) so private S3 links never leak, and expose a `hasVideo` flag so the
    // client can show play vs lock without needing the URL.
    // Content protection: only admins (the course editor) ever get raw file links.
    // Everyone else gets the "safe" response — no raw video / PPT / PDF links —
    // whether or not they asked for ?signed=true.
    const safe = signed || !isAdminUser;
    const signedCourse = safe
      ? {
          ...course,
          modules: course.modules.map((mod) => ({
            ...mod,
            lessons: mod.lessons.map((lesson) => {
              const canPlay = isEnrolled || lesson.isFree;
              return {
                ...lesson,
                hasVideo: !!lesson.videoUrl,
                // Never expose raw/private URLs for locked lessons.
                videoUrl: canPlay ? "" : "",   // signed on demand via /play
                notes: canPlay ? lesson.notes : "",
                // Lesson PPT / quiz / exercise PDFs: admin-only (students use module study material).
                pptUrl: "",
                quizPdfUrl: "",
                exercisePdfUrl: "",
                pptContent: canPlay ? lesson.pptContent : "",
                mediaId: null,
                hlsMasterUrl: null,
                hlsStatus: "none",
                hlsQualities: [] as string[],
                qualityUrls: {} as Record<string, string>,
              };
            }),
          })),
        }
      : course;

    // ── Sign module study material up front (old-style batch signing) ──
    // A module has only a handful of files (typically 4–5), so signing them all
    // here on course-open is cheap and simple. Enrolled users get signed,
    // ready-to-open URLs; non-enrolled users get the material stripped out so
    // private S3 links never leak. Runs for every non-admin request (and signed=true).
    if (safe) {
      await Promise.all(
        signedCourse.modules.map(async (mod: any) => {
          // Guests (try-before-sign-up) also get the PPT/PDF of modules that have a free lesson.
          const guestFreeModule = isGuestRole(authUser?.role) && (mod.lessons ?? []).some((l: any) => l.isFree);
          if (!isEnrolled && !isAdminUser && !guestFreeModule) {
            // Not enrolled (and not an admin) → don't expose any material URLs.
            // Names only (no links) in a separate field, so the website can show
            // them locked. Apps that don't know this field simply ignore it.
            mod.lockedMaterials = (mod.materials ?? []).map((mat: any) => ({ id: mat.id, title: mat.title, fileType: mat.fileType }));
            mod.materials = [];
            return;
          }
          mod.materials = await Promise.all(
            (mod.materials ?? []).map(async (mat: any) => {
              let signedUrl = mat.fileUrl;
              const alreadySigned = mat.fileUrl?.includes("X-Amz-Signature");
              if (!alreadySigned && getS3KeyFromUrl(mat.fileUrl)) {
                try {
                  signedUrl = await getSignedFileUrlFromUrl(mat.fileUrl, 3600);
                } catch {
                  signedUrl = mat.fileUrl; // fall back on signing failure
                }
              }
              return { ...mat, fileUrl: signedUrl };
            })
          );
        })
      );
    }

    return apiSuccess({
      course: {
        ...signedCourse,
        isEnrolled,
        accessEndsAt,
        accessExpired,
        // What "Unlock" buys. A ZenAlpha subject offers two choices: the ZenAlpha bundle (the
        // main fields, kept as before for older apps) or this subject alone (`single`).
        // Any other subject sells alone at the subject price, or at the course's own sale terms.
        purchase: {
          plan: course.inZenAlpha ? "zenalpha" : "course",
          ...(course.inZenAlpha ? priceFor(0, null) : priceFor(0, ownTerms(course), singleBase(false, course.title))),
          ...(course.inZenAlpha ? { single: priceFor(0, ownTerms(course), singleBase(true)) } : {}),
          // C and DSA: the live plan (live classes + recorded lessons) is a separate choice.
          ...(isLivePlanCourse(course.title) ? { live: priceFor(0, null, LIVE_TERMS) } : {}),
        },
        progressPercent,
        completedLessons: userProgress,
        // Real enrolled-student count (purchasers), for the hero "Students" stat.
        enrolledStudents: course._count?.enrollments || 0,
      },
    });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
