import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { isActiveEnrollment } from "@/app/lib/access";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { checkParentConsent } from "@/app/services/parent-consent.service";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { logger } from "@/app/lib/logger";
import {
  executeCode,
  isExecutionAvailable,
  VALID_LANGUAGE_IDS,
  LANGUAGE_NAMES,
  MAX_SOURCE_CODE_SIZE,
} from "@/app/lib/code-runner";
import { awardCodingSolve, type CodingReward } from "@/app/services/coding-reward.service";
import { XP_REWARDS } from "@/app/services/xp.service";
import { recalculateExerciseMedals } from "@/app/services/exercise-leaderboard.service";

/**
 * POST /api/code/submit
 * 
 * Submit code against all test cases (including hidden ones) — for "Submit" button.
 * Security: Auth, Rate limiting, Size limits, Max 20 test cases.
 */

const MAX_TEST_CASES_PER_RUN = 20;
const submitLimiter = createRateLimiter({ windowMs: 60_000, max: 5 });

export async function POST(req: NextRequest) {
  try {
    // 1. Auth (+ students need a verified parent first)
    const { error, user } = requireAuth(req);
    if (error) return error;
    const consentError = await checkParentConsent(user);
    if (consentError) return consentError;

    // 2. Rate limiting
    if (!submitLimiter.check(user!.userId)) {
      return apiError(429, "Rate limit exceeded. Maximum 5 submissions per minute. Please wait.");
    }

    const { exerciseId, source_code, language_id, courseId } = await req.json();

    // 3. Validate
    if (!exerciseId || !source_code?.trim() || !language_id || !courseId) {
      return apiError(400, "exerciseId, source_code, language_id, and courseId are required.");
    }
    if (source_code.length > MAX_SOURCE_CODE_SIZE) return apiError(400, "Source code too large. Maximum 50 KB allowed.");
    if (!VALID_LANGUAGE_IDS.includes(Number(language_id))) return apiError(400, "Invalid language_id.");
    if (!isExecutionAvailable()) return apiError(503, "No code execution engine configured.");

    // 4. Get exercise and test cases
    const exercise = await prisma.exercise.findUnique({
      where: { id: exerciseId },
      include: {
        testCases: { orderBy: { order: "asc" }, take: MAX_TEST_CASES_PER_RUN },
        lesson: { select: { isFree: true } },
      },
    });
    if (!exercise) return apiError(404, "Exercise not found.");

    // 5. Verify enrollment: user must be enrolled in the course OR lesson must be free
    const isLessonFree = exercise.lesson?.isFree === true;
    if (!isLessonFree) {
      const enrollment = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user!.userId, courseId } },
      });
      if (!isActiveEnrollment(enrollment)) {
        return apiError(403, "Access denied. You are not enrolled in this course.");
      }
    }

    const testCases = exercise.testCases;

    // No test cases — accept submission directly
    if (testCases.length === 0) {
      const submission = await prisma.exerciseSubmission.create({
        data: { userId: user!.userId, exerciseId, courseId, code: source_code.trim(), language: LANGUAGE_NAMES[Number(language_id)] || null, status: "submitted", passed: true },
      });
      await recalculateExerciseMedals(user!.userId, exerciseId); // lesson exercise medals (never throws)
      return apiSuccess({ passed: true, total_tests: 0, passed_tests: 0, results: [], submission_id: submission.id, message: "Solution submitted successfully. No test cases configured." });
    }

    // 6. Execute against all test cases (parallel with early compile-error abort)
    type TestResult = { test_case: number; passed: boolean; input: string; expected: string; actual: string; status: string; time: string | null; memory: number | null; is_hidden: boolean };
    const results: TestResult[] = [];
    let allPassed = true;
    // Each test case is its own run of the program: report the slowest one and the highest memory,
    // never a sum over the test cases.
    let slowestMs = 0;
    let maxMemory = 0;
    const noteTime = (t: string | null) => { const ms = t ? parseFloat(t) * 1000 : 0; if (ms > slowestMs) slowestMs = ms; };

    // Step A: Run first test case to detect compilation errors early
    const firstTC = testCases[0];
    let compilationFailed = false;
    try {
      const firstResult = await executeCode({ sourceCode: source_code, languageId: Number(language_id), stdin: firstTC.input });
      const stdout = firstResult.stdout.trim();
      const expected = firstTC.expectedOutput.trim();
      let statusStr = firstResult.status;
      const tcPassed = statusStr === "accepted" && stdout === expected;

      if (!tcPassed) { allPassed = false; if (statusStr === "accepted") statusStr = "wrong_answer"; }
      noteTime(firstResult.time);
      if (firstResult.memory && firstResult.memory > maxMemory) maxMemory = firstResult.memory;

      results.push({
        test_case: 1, passed: tcPassed,
        input: firstTC.isHidden ? "(hidden)" : firstTC.input,
        expected: firstTC.isHidden ? "(hidden)" : firstTC.expectedOutput,
        actual: firstTC.isHidden ? (tcPassed ? "(correct)" : "(wrong)") : (stdout || firstResult.stderr || firstResult.compile_output || "No output"),
        status: statusStr, time: firstResult.time, memory: firstResult.memory, is_hidden: firstTC.isHidden,
      });

      if (statusStr === "compilation_error") {
        compilationFailed = true;
      }
    } catch {
      results.push({ test_case: 1, passed: false, input: firstTC.isHidden ? "(hidden)" : firstTC.input, expected: firstTC.isHidden ? "(hidden)" : firstTC.expectedOutput, actual: "Execution service error", status: "internal_error", time: null, memory: null, is_hidden: firstTC.isHidden });
      allPassed = false;
    }

    // Step B: If compilation failed, skip all remaining (no point re-compiling same code)
    if (compilationFailed) {
      for (let j = 1; j < testCases.length; j++) {
        results.push({ test_case: j + 1, passed: false, input: testCases[j].isHidden ? "(hidden)" : testCases[j].input, expected: testCases[j].isHidden ? "(hidden)" : testCases[j].expectedOutput, actual: "Skipped (compilation error)", status: "compilation_error", time: null, memory: null, is_hidden: testCases[j].isHidden });
      }
      allPassed = false;
    }

    // Step C: Run remaining test cases in parallel (batches of 5 for controlled concurrency)
    if (!compilationFailed && testCases.length > 1) {
      const CONCURRENCY = 5;
      const remainingTCs = testCases.slice(1);

      for (let batchStart = 0; batchStart < remainingTCs.length; batchStart += CONCURRENCY) {
        const batch = remainingTCs.slice(batchStart, batchStart + CONCURRENCY);
        const batchResults = await Promise.all(
          batch.map(async (tc, batchIdx) => {
            const globalIdx = batchStart + batchIdx + 1; // 0-indexed offset (test_case starts at 2)
            try {
              const execResult = await executeCode({ sourceCode: source_code, languageId: Number(language_id), stdin: tc.input });
              const stdout = execResult.stdout.trim();
              const expected = tc.expectedOutput.trim();
              let statusStr = execResult.status;
              const tcPassed = statusStr === "accepted" && stdout === expected;

              if (!tcPassed) { if (statusStr === "accepted") statusStr = "wrong_answer"; }
              return {
                test_case: globalIdx + 1, passed: tcPassed,
                input: tc.isHidden ? "(hidden)" : tc.input,
                expected: tc.isHidden ? "(hidden)" : tc.expectedOutput,
                actual: tc.isHidden ? (tcPassed ? "(correct)" : "(wrong)") : (stdout || execResult.stderr || execResult.compile_output || "No output"),
                status: statusStr, time: execResult.time, memory: execResult.memory, is_hidden: tc.isHidden,
              } as TestResult;
            } catch {
              return {
                test_case: globalIdx + 1, passed: false,
                input: tc.isHidden ? "(hidden)" : tc.input,
                expected: tc.isHidden ? "(hidden)" : tc.expectedOutput,
                actual: "Execution service error", status: "internal_error", time: null, memory: null, is_hidden: tc.isHidden,
              } as TestResult;
            }
          })
        );

        for (const r of batchResults) {
          results.push(r);
          if (!r.passed) allPassed = false;
          noteTime(r.time);
          if (r.memory && r.memory > maxMemory) maxMemory = r.memory;
        }
      }
    }

    // 7. Determine overall status
    const passedCount = results.filter((r) => r.passed).length;
    let overallStatus = "wrong_answer";
    if (allPassed) overallStatus = "accepted";
    else if (results.some((r) => r.status === "compilation_error")) overallStatus = "compilation_error";
    else if (results.some((r) => r.status === "time_limit")) overallStatus = "time_limit";
    else if (results.some((r) => r.status === "runtime_error")) overallStatus = "runtime_error";

    // 8. Save submission
    const submission = await prisma.exerciseSubmission.create({
      data: {
        userId: user!.userId, exerciseId, courseId,
        code: source_code.trim(),
        language: LANGUAGE_NAMES[Number(language_id)] || null,
        passed: allPassed, status: overallStatus,
        executionTime: Math.round(slowestMs) || null,
        memoryUsed: maxMemory || null,
        output: results.map((r) => `TC${r.test_case}: ${r.status}`).join(" | "),
      },
    });

    // 9. Coins for the first solve, by difficulty (server checked every test, so this is trusted).
    //    Never fail the submission because of the reward.
    let reward: CodingReward | null = null;
    if (allPassed) {
      try {
        reward = await awardCodingSolve(user!.userId, exerciseId);
      } catch (err) {
        logger.error("code-submit", "reward_failed", { error: err instanceof Error ? err.message : "Unknown" });
      }
    }
    // 10. Lesson exercise medals: every submission counts (part marks = % of test cases passed).
    await recalculateExerciseMedals(user!.userId, exerciseId); // never throws

    return apiSuccess({
      passed: allPassed,
      total_tests: testCases.length,
      passed_tests: passedCount,
      results,
      submission_id: submission.id,
      coinsAwarded: reward?.coinsAwarded ?? 0,
      rank: reward?.rank ?? null,
      alreadyRewarded: reward?.alreadyRewarded ?? false,
      medal: null, // solve-order medals are no longer given for exercises (older apps read this field)
      // XP for the first solve (it counts once per exercise).
      xpEarned: reward && !reward.alreadyRewarded ? XP_REWARDS.exercise : 0,
      // Execution time = the slowest test case (one real run of the program), memory = the highest test case.
      time: slowestMs > 0 ? (slowestMs / 1000).toFixed(3) + "s" : null,
      memory: maxMemory > 0 ? (maxMemory / 1024).toFixed(2) + " MB" : null,
      message: allPassed ? `All ${testCases.length} test cases passed! 🎉` : `${passedCount}/${testCases.length} test cases passed.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("jwt") || msg.includes("token")) return apiError(401, "Unauthorized.");
    logger.error("code-submit", "unhandled_error", { error: msg });
    return apiError(500, "Internal server error.");
  }
}
