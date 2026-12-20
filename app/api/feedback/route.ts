import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";

/**
 * POST /api/feedback
 * Submit app rating and optional feedback text.
 * Used by: Desktop app "Rate Us" section, Mobile app
 * 
 * Body: { rating: 1-5, feedback?: string, lessonId?, lessonTitle? }
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    const body = await req.json();
    const { rating, feedback, lessonId, lessonTitle } = body;

    if (!rating || rating < 1 || rating > 5) {
      return apiError(400, "Rating must be between 1 and 5");
    }

    const data = {
      email: user!.email || user!.userId,
      answers: {
        type: lessonId ? "lesson_rating" : "app_rating",
        rating: Math.round(rating),
        feedback: feedback?.trim() || "",
        lessonId: lessonId || null,
        lessonTitle: lessonTitle || null,
        platform: "desktop",
        userId: user!.userId,
        timestamp: new Date().toISOString(),
      },
      result: `${Math.round(rating)} stars`,
    };

    // One rating per person (per lesson, or one for the app), like the Play Store:
    // rating again changes the earlier rating instead of adding another one.
    const existing = await prisma.surveyResponse.findFirst({
      where: {
        AND: [
          { answers: { path: ["userId"], equals: user!.userId } },
          lessonId
            ? { answers: { path: ["lessonId"], equals: lessonId } }
            : { answers: { path: ["type"], equals: "app_rating" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      select: { id: true },
    });

    if (existing) {
      await prisma.surveyResponse.update({ where: { id: existing.id }, data });
      return apiSuccess({ message: "Your rating has been updated. Thank you! 🎉", updated: true });
    }

    await prisma.surveyResponse.create({ data });

    return apiSuccess({ message: "Thank you for your feedback! 🎉" });
  } catch {
    return apiError(500, "Internal server error");
  }
}
