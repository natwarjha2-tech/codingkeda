import { apiSuccess, apiError } from "@/app/lib/response";
import { getEnrolledStudentCount } from "@/app/services/home.service";

/**
 * GET /api/public/stats — public numbers for About screens (read-only, no login).
 * `students` = different people enrolled in at least one active course (one
 * student in 3 courses counts once), the same number the website home page shows.
 * Cached 5 minutes inside home.service.
 */
export async function GET() {
  try {
    return apiSuccess({ students: await getEnrolledStudentCount() });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
