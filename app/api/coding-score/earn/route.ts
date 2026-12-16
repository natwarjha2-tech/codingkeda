import { NextRequest } from "next/server";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { checkParentConsent } from "@/app/services/parent-consent.service";
import { logger } from "@/app/lib/logger";
import { awardCodingSolve } from "@/app/services/coding-reward.service";

/**
 * POST /api/coding-score/earn   body: { problemId }
 *
 * A Code Arena problem was solved (all its test cases passed in the app). The server gives the
 * points and coins for the problem's difficulty, once per student per problem. Anything else the
 * app sends (points, coins, difficulty) is ignored. Older apps also send a "7-Day Streak Bonus";
 * the streak no longer exists, so that (and "My Own" problems) gets nothing, without an error.
 *
 * → { alreadyEarned, coinsAwarded, pointsAwarded, points, rank, message }
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const consentError = await checkParentConsent(user);
    if (consentError) return consentError;

    const body = (await req.json().catch(() => ({}))) as { problemId?: unknown };
    const problemId = typeof body.problemId === "string" ? body.problemId.trim().slice(0, 100) : "";
    if (!problemId) return apiError(400, "problemId is required.");

    const r = await awardCodingSolve(user!.userId, problemId);
    if (!r) {
      return apiSuccess({ alreadyEarned: false, coinsAwarded: 0, pointsAwarded: 0, points: 0, rank: null, message: "No reward for this problem." });
    }
    if (r.alreadyRewarded) {
      return apiSuccess({ alreadyEarned: true, coinsAwarded: 0, pointsAwarded: 0, points: r.points, rank: null, message: "Already rewarded for this problem." });
    }
    return apiSuccess({
      alreadyEarned: false,
      coinsAwarded: r.coinsAwarded,
      pointsAwarded: r.points,
      points: r.points,
      rank: r.rank,
      message: `+${r.points} points · +${r.coinsAwarded} coins earned!`,
    });
  } catch (err) {
    logger.error("coding-score", "earn_error", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Internal server error.");
  }
}
