/**
 * Codo Sparks ⚡ — shared constants (no database imports, safe for the browser).
 *
 *  - Every student gets SPARK_SIGNUP_BONUS sparks once, plus SPARK_DAILY_FREE
 *    free questions every day (reset at midnight India time).
 *  - Each Codo question uses the free questions first, then 1 spark.
 *  - Guests (try-before-sign-up) get GUEST_SPARKS questions in total.
 *  - Spark packs are bought on the WEBSITE only (Google Play rules for in-app
 *    digital goods), through the existing Razorpay checkout.
 */
export const SPARKS_NAME = "Codo Sparks";
export const SPARK_COST_PER_QUESTION = 1;
export const SPARK_SIGNUP_BONUS = 100;
export const SPARK_DAILY_FREE = 5;
export const GUEST_SPARKS = 3;

export interface SparkPack {
  id: string; // stored as Payment.plan = "sparks_<id>"
  sparks: number;
  price: number; // ₹
  label: string;
  tag?: string;
}

/** The server reads prices from here only; the browser never sends an amount. */
export const SPARK_PACKS: SparkPack[] = [
  { id: "150", sparks: 150, price: 99, label: "Starter pack" },
  { id: "400", sparks: 400, price: 199, label: "Super pack", tag: "Best value" },
];

export const SPARK_PLAN_PREFIX = "sparks_";
export const sparkPlanId = (packId: string) => `${SPARK_PLAN_PREFIX}${packId}`;
export const isSparkPlan = (plan: string | null | undefined) => !!plan && plan.startsWith(SPARK_PLAN_PREFIX);
export const packForPlan = (plan: string | null | undefined) =>
  isSparkPlan(plan) ? SPARK_PACKS.find((p) => sparkPlanId(p.id) === plan) ?? null : null;
