import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { syncStudentOnEnroll } from "@/app/lib/sync-student";
import { hasCourseAccess } from "@/app/lib/access";

/**
 * POST /api/courses/[id]/enroll
 *
 * Every course is paid: access is created ONLY by a confirmed payment (the
 * Razorpay webhook → grantPlanAccess, with its expiry). This route never creates
 * access: it succeeds only when the student already has active access, and
 * refuses otherwise. (It used to create a free, never-expiring enrollment for any
 * course, which let anyone skip payment.)
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: courseId } = await params;
    const { error, user } = requireAuth(req);
    if (error) return error;

    const course = await prisma.course.findUnique({ where: { id: courseId } });
    if (!course) return apiError(404, "Course not found.");

    if (!(await hasCourseAccess(user!.userId, courseId))) {
      return apiError(403, "You don't have access to this course yet.");
    }

    await syncStudentOnEnroll(user!.userId);
    return apiSuccess({ message: "Enrolled successfully." });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
