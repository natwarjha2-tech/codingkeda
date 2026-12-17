import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { MEDALS, medalLabel, type MedalInfo } from "@/app/lib/medals";
import { cardDetails, medalCard } from "@/app/lib/activity-card";
import { getCodingMedals } from "@/app/services/coding-medals.service";
import { myExerciseScores } from "@/app/services/exercise-leaderboard.service";
import { weekLabel } from "@/app/services/weekly-coding.service";

/**
 * Coding and weekly-challenge medals as achievement items (mobile, ?include=coding).
 * Weekly: "Weekly Challenge · Week 51, 2026 · <problem>". Exercise: "<course> · <module> · <lesson>"
 * with the problem as the title line. No instructor: these medals are not given by a teacher.
 */
async function codingAchievementItems(userId: string, studentName: string) {
  const { badges } = await getCodingMedals(userId);
  const lessonIds = [...new Set(badges.map((b) => b.lessonId).filter((v): v is string => !!v))];
  const lessons = lessonIds.length
    ? await prisma.lesson.findMany({
        where: { id: { in: lessonIds } },
        select: { id: true, title: true, module: { select: { title: true, course: { select: { title: true } } } } },
      })
    : [];
  const lessonMap = new Map(lessons.map((l) => [l.id, l]));
  return badges.map((b, i) => {
    const lesson = b.lessonId ? lessonMap.get(b.lessonId) : undefined;
    const weekly = b.kind === "weekly";
    const medal = (MEDALS as Record<string, MedalInfo>)[b.key];
    return {
      card: medal
        ? medalCard({
            medal, rank: b.rank, coins: b.coins, problemTitle: b.title, weekKey: b.weekKey,
            place: { courseTitle: lesson?.module?.course?.title, moduleTitle: lesson?.module?.title, lessonTitle: lesson?.title },
            // No instructor: coding and weekly medals are not given by a teacher.
            details: cardDetails([{ label: "Awarded to", value: studentName }]),
          })
        : null,
      id: `coding-${i}-${b.earnedAt}`,
      title: `${b.label} · ${b.title}`,
      badgeType: b.key,
      courseTitle: weekly ? "Weekly Challenge" : lesson?.module?.course?.title || "Coding Exercise",
      moduleTitle: weekly ? (b.weekKey ? weekLabel(b.weekKey) : "") : lesson?.module?.title || "",
      lessonTitle: weekly ? "" : lesson?.title || "",
      instructor: "",
      institute: "",
      adminName: "CodingKida",
      studentName,
      rank: b.rank,
      coins: b.coins,
      earnedAt: b.earnedAt,
      founderName: "CodingKida Team",
    };
  });
}

/**
 * GET /api/achievements
 * Get achievements for the authenticated user with full details.
 * Returns: certificate-style data with lesson, course, instructor info.
 * 
 * Pagination (optional, backward-compatible):
 *   ?page=1&limit=20 → paginated response
 *   No params → returns all achievements (legacy behavior)
 */
export async function GET(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    // Parse optional pagination params
    const pageParam = req.nextUrl.searchParams.get("page");
    const limitParam = req.nextUrl.searchParams.get("limit");
    const page = pageParam ? Math.max(1, parseInt(pageParam, 10) || 1) : null;
    const limit = limitParam ? Math.min(100, Math.max(1, parseInt(limitParam, 10) || 20)) : null;
    const isPaginated = page !== null && limit !== null;

    // Get total count for pagination metadata
    const totalCount = await prisma.achievement.count({
      where: { userId: user!.userId },
    });

    // Opt-in (?include=coding, used by the mobile app): also list coding and
    // weekly-challenge medals. Off by default so the desktop app is unchanged.
    const includeCoding = req.nextUrl.searchParams.get("include") === "coding" && !isPaginated;

    // Get student name (shown as "Awarded to" on every achievement)
    const student = await prisma.user.findUnique({
      where: { id: user!.userId },
      select: { name: true, email: true },
    });
    const studentName = student?.name || "Student";
    const codingItems = includeCoding ? await codingAchievementItems(user!.userId, studentName) : [];

    if (totalCount === 0) {
      return apiSuccess({
        achievements: codingItems,
        totalCount: codingItems.length,
        ...(isPaginated && { page, limit, totalPages: 0 }),
      });
    }

    // Fetch achievements with optional pagination
    const achievements = await prisma.achievement.findMany({
      where: { userId: user!.userId },
      orderBy: { createdAt: "desc" },
      ...(isPaginated && { skip: (page - 1) * limit, take: limit }),
    });

    // Get lesson details for each achievement
    const lessonIds = [...new Set(achievements.map(a => a.lessonId))];
    const lessons = await prisma.lesson.findMany({
      where: { id: { in: lessonIds } },
      select: {
        id: true,
        title: true,
        module: {
          select: {
            title: true,
            course: {
              select: {
                id: true,
                title: true,
                instructor: true,
                institute: true,
                createdBy: true,
              },
            },
          },
        },
      },
    });

    const lessonMap = new Map(lessons.map(l => [l.id, l]));

    // Get admin/creator details
    const creatorIds = [...new Set(lessons.map(l => l.module.course.createdBy).filter(Boolean))] as string[];
    const creators = await prisma.user.findMany({
      where: { id: { in: creatorIds } },
      select: { id: true, name: true, email: true },
    });
    const creatorMap = new Map(creators.map(u => [u.id, u]));

    // Get quiz scores for all lesson achievements in a single query (no N+1)
    const allAttempts = await prisma.quizAttempt.findMany({
      where: { userId: user!.userId, lessonId: { in: lessonIds } },
      select: { lessonId: true, correct: true },
    });

    // Group by lessonId and calculate scores in-memory
    const quizScores: Record<string, number> = {};
    const attemptsByLesson: Record<string, { total: number; correct: number }> = {};
    for (const attempt of allAttempts) {
      if (!attempt.lessonId) continue;
      if (!attemptsByLesson[attempt.lessonId]) {
        attemptsByLesson[attempt.lessonId] = { total: 0, correct: 0 };
      }
      attemptsByLesson[attempt.lessonId].total++;
      if (attempt.correct) attemptsByLesson[attempt.lessonId].correct++;
    }
    for (const [lessonId, data] of Object.entries(attemptsByLesson)) {
      quizScores[lessonId] = Math.round((data.correct / data.total) * 100);
    }
    // Lesson exercise medals show the exercise score instead of the quiz score.
    const isExerciseMedal = (badgeType: string) => badgeType.startsWith("exercise-");
    const exerciseScores = await myExerciseScores(
      user!.userId,
      [...new Set(achievements.filter((a) => isExerciseMedal(a.badgeType)).map((a) => a.lessonId))],
    );

    // Build certificate-style achievement data
    const certificateData = achievements.map(a => {
      const lesson = lessonMap.get(a.lessonId);
      const course = lesson?.module?.course;
      const creator = course?.createdBy ? creatorMap.get(course.createdBy) : null;
      const exerciseMedal = isExerciseMedal(a.badgeType);
      const rank = a.badgeType === "super-master" || a.badgeType === "exercise-gold" ? 1
        : a.badgeType === "master" || a.badgeType === "exercise-silver" ? 2 : 3;
      const medal = (MEDALS as Record<string, MedalInfo>)[a.badgeType] ?? MEDALS.pro;
      const instructor = course?.instructor || "CodingKida Team";
      const score = (exerciseMedal ? exerciseScores[a.lessonId] : quizScores[a.lessonId]) || 0;

      return {
        // Same card on every app (new field; older apps ignore it).
        card: medalCard({
          medal, rank, coins: medal.coins,
          place: { courseTitle: course?.title, moduleTitle: lesson?.module?.title, lessonTitle: lesson?.title },
          details: cardDetails([
            { label: "Awarded to", value: studentName },
            { label: "Instructor", value: instructor },
            { label: exerciseMedal ? "Exercise score" : "Quiz score", value: score ? `${score}%` : "" },
          ]),
        }),
        id: a.id,
        // New medal names (Quiz Gold / Silver / Bronze), also for badges saved with the old names.
        title: medalLabel(a.badgeType) !== a.badgeType ? medalLabel(a.badgeType) : a.title,
        badgeType: a.badgeType,
        lessonTitle: lesson?.title || "Unknown Lesson",
        moduleTitle: lesson?.module?.title || "",
        courseTitle: course?.title || "Unknown Course",
        instructor,
        institute: course?.institute || "",
        adminName: creator?.name || course?.instructor || "CodingKida",
        studentName,
        score,
        rank,
        earnedAt: a.createdAt,
        founderName: "CodingKida Team",
      };
    });

    const allItems = codingItems.length
      ? [...certificateData, ...codingItems].sort(
          (a, b) => new Date(b.earnedAt).getTime() - new Date(a.earnedAt).getTime()
        )
      : certificateData;

    return apiSuccess({
      achievements: allItems,
      totalCount: totalCount + codingItems.length,
      ...(isPaginated && { page, limit, totalPages: Math.ceil(totalCount / limit) }),
    });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
