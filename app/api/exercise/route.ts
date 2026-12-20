import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { extractUser, requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { checkParentConsent } from "@/app/services/parent-consent.service";
import { gradeWithAI, aiUnavailableResponse } from "@/app/lib/ai-grading";
import { recalculateExerciseMedals } from "@/app/services/exercise-leaderboard.service";

/**
 * GET /api/exercise?lessonId=xxx
 * Get all exercises for a lesson
 */
export async function GET(req: NextRequest) {
  try {
    const lessonId = req.nextUrl.searchParams.get("lessonId");
    if (!lessonId) return apiError(400, "lessonId is required.");

    const exercises = await prisma.exercise.findMany({
      where: { lessonId },
      orderBy: { order: "asc" },
      select: {
        id: true, title: true, description: true, difficulty: true, type: true,
        language: true, starterCode: true, hints: true, timeLimit: true, memoryLimit: true, order: true,
        bestSolution: true, inputFormat: true, outputFormat: true, constraints: true,
        explanation: true, tags: true, timeComplexity: true, spaceComplexity: true,
      },
    });

    // Signed in: say which exercises this student already tried / solved, so the
    // app can show "You attempted this exercise before" on any device (like the quiz).
    const user = extractUser(req);
    if (user?.userId && exercises.length > 0) {
      try {
        const subs = await prisma.exerciseSubmission.groupBy({
          by: ["exerciseId", "passed"],
          where: { userId: user.userId, exerciseId: { in: exercises.map((e) => e.id) } },
        });
        const tried = new Set(subs.map((s) => s.exerciseId));
        const solved = new Set(subs.filter((s) => s.passed).map((s) => s.exerciseId));
        return apiSuccess({
          exercises: exercises.map((e) => ({ ...e, attempted: tried.has(e.id), solved: solved.has(e.id) })),
        });
      } catch { /* status is optional — fall through to the plain list */ }
    }

    return apiSuccess({ exercises });
  } catch {
    return apiError(500, "Internal server error.");
  }
}

/**
 * POST /api/exercise
 * Submit an exercise attempt
 * Body: { exerciseId, code, courseId, language? }
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const consentError = await checkParentConsent(user);
    if (consentError) return consentError;

    const { exerciseId, code, courseId, language } = await req.json();

    if (!exerciseId || !code?.trim() || !courseId) {
      return apiError(400, "exerciseId, code, and courseId are required.");
    }

    const exercise = await prisma.exercise.findUnique({ where: { id: exerciseId } });
    if (!exercise) return apiError(404, "Exercise not found.");

    // Evaluate using Gemini AI
    const prompt = `You are an expert code reviewer for an EdTech platform. Evaluate this student's exercise submission.

EXERCISE: ${exercise.title || exercise.description}
DESCRIPTION: ${exercise.description}
${exercise.solution ? "EXPECTED SOLUTION: " + exercise.solution : ""}

STUDENT'S ANSWER:
${code}

Respond ONLY with valid JSON (no markdown):
{"passed": true/false, "feedback": "Brief 1-2 sentence feedback explaining why correct or what to improve"}`;

    // No clear AI verdict (busy / timed out / not configured) → don't grade and
    // save nothing, so the student can submit the same answer again.
    const grade = await gradeWithAI(prompt);
    if (!grade) return aiUnavailableResponse();
    const { passed, feedback } = grade;

    // Save submission
    const submission = await prisma.exerciseSubmission.create({
      data: {
        userId: user!.userId,
        exerciseId,
        courseId,
        code: code.trim(),
        language: language || null,
        passed,
      },
    });
    await recalculateExerciseMedals(user!.userId, exerciseId); // lesson exercise medals (never throws)

    return apiSuccess({
      passed,
      submissionId: submission.id,
      message: passed ? feedback || "Correct! Well done." : feedback || "Not quite right. Keep trying!",
    });
  } catch {
    return apiError(500, "Internal server error.");
  }
}
