import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { extractUser, requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { realUsersOr } from "@/app/lib/guest";
import { publicName } from "@/app/lib/name";
import { awardCodingSolve, rewardRowsFor } from "@/app/services/coding-reward.service";
import { logger } from "@/app/lib/logger";

/**
 * GET /api/coding-problems/leaderboard?problemId=xxx
 * 
 * Returns leaderboard for a specific coding problem.
 * Ranks users by: submission order (earlier = better rank)
 * 
 * POST /api/coding-problems/leaderboard
 * Record the user's solve after a successful submission. Points + coins by difficulty
 * (app/lib/coding-points.ts), once per student per problem.
 *
 * Body: { problemId, qualityTag? }
 */

export async function GET(req: NextRequest) {
  try {
    const problemId = req.nextUrl.searchParams.get("problemId");
    if (!problemId) return apiError(400, "problemId is required.");

    // Every student's reward row for this problem (new and older formats), first solve first.
    const transactions = await prisma.coinTransaction.findMany({
      where: {
        AND: [
          rewardRowsFor(problemId),
          realUsersOr(extractUser(req)?.userId), // guests hidden from others
        ],
      },
      orderBy: { createdAt: "asc" },
      select: {
        userId: true,
        coins: true,
        createdAt: true,
        user: { select: { name: true } },
      },
    });

    // Build leaderboard — first submission per user only
    const seen = new Set<string>();
    const leaderboard: {
      rank: number;
      name: string;
      coins: number;
      submittedAt: string;
    }[] = [];

    for (const tx of transactions) {
      if (seen.has(tx.userId)) continue;
      seen.add(tx.userId);
      leaderboard.push({
        rank: leaderboard.length + 1,
        name: publicName(tx.user?.name),
        coins: tx.coins,
        submittedAt: tx.createdAt.toISOString(),
      });
    }

    return apiSuccess({
      problemId,
      leaderboard: leaderboard.slice(0, 50),
      totalParticipants: leaderboard.length,
    });
  } catch (err) {
    logger.error("coding-leaderboard", "get_error", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Internal server error.");
  }
}

/**
 * POST — Record a solve (first solve only). Same reward as /api/coding-score/earn and
 * /api/code/submit (awardCodingSolve): points + coins by difficulty, paid once, whichever
 * of these routes is called first.
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;

    const { problemId, qualityTag } = await req.json();
    if (!problemId) return apiError(400, "problemId is required.");

    const r = await awardCodingSolve(user!.userId, String(problemId));
    if (!r) return apiError(404, "This problem is not on the leaderboard.");
    if (r.alreadyRewarded) return apiSuccess({ alreadyRanked: true, message: "Already ranked for this problem." });

    return apiSuccess({
      rank: r.rank,
      coinsAwarded: r.coinsAwarded,
      pointsAwarded: r.points,
      qualityTag: qualityTag || "green",
      message: `Rank #${r.rank}! +${r.points} points · +${r.coinsAwarded} coins earned!`,
    });
  } catch (err) {
    logger.error("coding-leaderboard", "post_error", { error: err instanceof Error ? err.message : "Unknown" });
    return apiError(500, "Internal server error.");
  }
}
