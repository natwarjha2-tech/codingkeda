import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAdmin } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";

/**
 * GET /api/admin/live-class-demos
 *
 * Admin-only. Returns all demo registrations with total count,
 * most recent first. Supports optional ?subject= filter and
 * ?page= / ?limit= pagination.
 */
export async function GET(req: NextRequest) {
  const { error } = requireAdmin(req);
  if (error) return error;

  try {
    const { searchParams } = req.nextUrl;
    const subject = searchParams.get("subject")?.trim() || undefined;
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") || "50", 10)));
    const skip = (page - 1) * limit;

    const where = subject ? { subject } : {};

    const [total, registrations] = await Promise.all([
      prisma.liveClassDemoRegistration.count({ where }),
      prisma.liveClassDemoRegistration.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip,
        take: limit,
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          subject: true,
          createdAt: true,
        },
      }),
    ]);

    return apiSuccess({ total, page, limit, registrations });
  } catch (err) {
    return apiError(500, "Internal server error.");
  }
}
