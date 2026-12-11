/**
 * Prices. The SERVER decides every amount from these numbers; nothing the
 * browser sends can change them. Browser-safe (no server imports), so the
 * payment page shows exactly what the server will charge.
 *
 *   ZenAlpha (AI, Cyber Safety, Robotics, GreenTech) and every single subject:
 *   ₹1,999 list price, 70% off = ₹599, for 3 months.
 *   A coupon then takes up to 30% off the price.
 *
 * One course can carry its own terms (Course.salePrice / listPrice / accessDays),
 * for example the live C and DSA courses at ₹999 for a year. A course with no
 * sale price uses the standard plan above.
 */

export type PlanId = "zenalpha" | "course";

export const PLAN_LIST_PRICE = 1999; // ₹, shown struck out
export const PLAN_OFF_PERCENT = 70; // shown as "70% OFF"
export const PLAN_PRICE = 599; // ₹ after the 70% (1999 × 0.30 ≈ 600, shown as 599)
export const COUPON_MAX_PERCENT = 30; // coupons never take more than this
export const ACCESS_DAYS = 90; // 3 months
export const ZENALPHA_NAME = "ZenAlpha";

/** Optional sale terms stored on one course. Empty = the standard plan. */
export interface CourseTerms {
  salePrice?: number | null;
  listPrice?: number | null;
  accessDays?: number | null;
}

export interface PlanTerms {
  listPrice: number;
  price: number;
  offPercent: number;
  accessDays: number;
}

export interface PriceBreakdown extends PlanTerms {
  couponPercent: number;
  couponOff: number;
  finalPrice: number;
}

const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/**
 * The price, struck-out price, % off and access length that apply. A course with a
 * valid sale price (whole rupees, 1 to 100000) uses its own terms; anything else
 * falls back to the standard plan, so a bad value can never produce a strange price.
 */
export function planTerms(terms?: CourseTerms | null): PlanTerms {
  const sale = terms?.salePrice;
  if (!isWhole(sale) || sale < 1 || sale > 100000) {
    return { listPrice: PLAN_LIST_PRICE, price: PLAN_PRICE, offPercent: PLAN_OFF_PERCENT, accessDays: ACCESS_DAYS };
  }
  const listRaw = terms?.listPrice;
  const list = isWhole(listRaw) && listRaw >= sale ? listRaw : sale;
  const daysRaw = terms?.accessDays;
  const accessDays = isWhole(daysRaw) && daysRaw >= 1 && daysRaw <= 1095 ? daysRaw : ACCESS_DAYS;
  const offPercent = list > sale ? Math.round(((list - sale) / list) * 100) : 0;
  return { listPrice: list, price: sale, offPercent, accessDays };
}

/** The price of a plan with an optional coupon (the coupon is capped at 30%). */
export function priceFor(couponPercent = 0, terms?: CourseTerms | null): PriceBreakdown {
  const plan = planTerms(terms);
  const pct = Math.max(0, Math.min(COUPON_MAX_PERCENT, Math.floor(Number(couponPercent) || 0)));
  const couponOff = Math.round((plan.price * pct) / 100);
  return {
    ...plan,
    couponPercent: pct,
    couponOff,
    finalPrice: Math.max(1, plan.price - couponOff),
  };
}

/** "3 months", "6 months" or "1 year" for an access length in days. */
export function accessLabel(days: number): string {
  if (days >= 360 && days % 365 === 0) {
    const y = days / 365;
    return `${y} year${y === 1 ? "" : "s"}`;
  }
  const m = Math.max(1, Math.round(days / 30));
  return `${m} month${m === 1 ? "" : "s"}`;
}

export const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
