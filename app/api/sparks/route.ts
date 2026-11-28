import { NextRequest } from "next/server";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { logger } from "@/app/lib/logger";
import { getSparkStatus, sparkHistory } from "@/app/services/sparks.service";
import { SPARKS_NAME, SPARK_COST_PER_QUESTION, SPARK_PACKS } from "@/app/lib/sparks";

export const runtime = "nodejs";

/**
 * GET /api/sparks?history=1
 * The student's Codo Sparks: balance, free questions left today, the packs on
 * sale (website checkout) and, with history=1, the recent spark history.
 */
export async function GET(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const status = await getSparkStatus(user!.userId, user!.role);
    const withHistory = req.nextUrl.searchParams.get("history") === "1";
    return apiSuccess({
      name: SPARKS_NAME,
      costPerQuestion: SPARK_COST_PER_QUESTION,
      ...status, // balance, freeLeftToday, dailyFree, canAsk, guest
      packs: status.guest ? [] : SPARK_PACKS,
      ...(withHistory ? { history: await sparkHistory(user!.userId) } : {}),
    });
  } catch (err) {
    logger.error("sparks", "get_error", { error: err instanceof Error ? err.message : "unknown" });
    return apiError(500, "Could not load your Codo Sparks.");
  }
}
