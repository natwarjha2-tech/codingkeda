/**
 * Prices. The SERVER decides every amount from these numbers; nothing the
 * browser sends can change them. Browser-safe (no server imports), so the
 * payment page shows exactly what the server will charge.
 *
 *   Three standard prices, all for 3 months:
 *   - ZenAlpha bundle (AI, Cyber Safety, Robotics, GreenTech together):
 *     ₹2,000 list, 65% off = ₹699.
 *   - One ZenAlpha subject on its own (AI, Cyber Safety, Robotics, GreenTech): ₹1,999 list = ₹249.
 *   - Any other subject (C, DSA), recorded lessons: ₹1,999 list = ₹499.
 *   A single subject never includes live classes (those are only in the live C / DSA plan).
 *   - Live C or live DSA (live classes + recorded lessons): ₹2,000 list, 50% off = ₹999, for 1 year.
 *   A coupon then takes up to 30% off the price.
 *
 * One course can carry its own terms (Course.salePrice / listPrice / accessDays),
 * for example the live C and DSA courses at ₹999 for a year. Own terms always win
 * over the standard prices above.
 */

export type PlanId = "zenalpha" | "course" | "live";

/**
 * Courses that are also sold as a LIVE plan (live classes with a teacher + the recorded lessons).
 * Matched on the course title as it appears in the admin panel (case does not matter).
 * Bought as a plain subject, these courses give the recorded lessons only (₹499, 3 months)
 * and do not include the live classes.
 */
export const LIVE_COURSE_TITLES = [
  "c", "c programming", "c language",
  "dsa", "data structures and algorithms", "data structures & algorithms",
];
export function isLivePlanCourse(title?: string | null): boolean {
  return LIVE_COURSE_TITLES.includes(String(title ?? "").trim().toLowerCase());
}

/**
 * The ZenAlpha subjects, matched on the course title (case does not matter). Sold on their own
 * they cost the ZenAlpha single price (₹249) even when the course is not marked "Include in ZenAlpha".
 */
export const ZEN_SUBJECT_TITLES = [
  "ai", "artificial intelligence",
  "cyber safety", "cybersafety", "cyber security",
  "robotics",
  "greentech", "green tech", "green technology",
];
export function isZenSubjectCourse(title?: string | null): boolean {
  return ZEN_SUBJECT_TITLES.includes(String(title ?? "").trim().toLowerCase());
}

export const PLAN_LIST_PRICE = 2000; // ₹, shown struck out
export const PLAN_OFF_PERCENT = 65; // shown as "65% OFF" ((2000 − 699) ÷ 2000 = 65.05%)
export const PLAN_PRICE = 699; // ₹ sale price for the ZenAlpha bundle (the default plan)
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

/** ZenAlpha bundle: all 4 subjects in one payment. */
export const BUNDLE_TERMS: PlanTerms = {
  listPrice: PLAN_LIST_PRICE,
  price: PLAN_PRICE,
  offPercent: PLAN_OFF_PERCENT,
  accessDays: ACCESS_DAYS,
};
/** Struck-out price shown for every single subject. */
export const SUBJECT_LIST_PRICE = 1999;
const offFrom = (list: number, price: number) => Math.round(((list - price) / list) * 100);
/** One ZenAlpha subject bought on its own (AI, Cyber Safety, Robotics, GreenTech): ₹249, 88% off. */
export const ZEN_SINGLE_TERMS: PlanTerms = { listPrice: SUBJECT_LIST_PRICE, price: 249, offPercent: offFrom(SUBJECT_LIST_PRICE, 249), accessDays: ACCESS_DAYS };
/** Any other single subject (C, DSA), recorded lessons only: ₹499, 75% off. */
export const SUBJECT_TERMS: PlanTerms = { listPrice: SUBJECT_LIST_PRICE, price: 499, offPercent: offFrom(SUBJECT_LIST_PRICE, 499), accessDays: ACCESS_DAYS };
/** Live C or live DSA: live classes with a teacher plus the recorded lessons, for 1 year. */
export const LIVE_TERMS: PlanTerms = { listPrice: 2000, price: 999, offPercent: 50, accessDays: 365 };

/**
 * Sale terms stored on the course row, or null when they must be ignored. C and DSA always use
 * the fixed recorded (₹499) and live (₹999) prices above, and the ZenAlpha subjects always cost
 * ₹249, whatever is stored on the course.
 */
export function ownTerms<T extends CourseTerms & { title?: string | null }>(course: T | null | undefined): CourseTerms | null {
  if (!course || isLivePlanCourse(course.title) || isZenSubjectCourse(course.title)) return null;
  return course;
}

/**
 * The standard prices that apply to a course sold on its own: a ZenAlpha subject (marked
 * "Include in ZenAlpha", or titled AI / Cyber Safety / Robotics / GreenTech) uses the ZenAlpha
 * single price, every other subject uses the subject price.
 */
export function singleBase(inZenAlpha: boolean, title?: string | null): PlanTerms {
  return inZenAlpha || isZenSubjectCourse(title) ? ZEN_SINGLE_TERMS : SUBJECT_TERMS;
}

const isWhole = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n);

/**
 * The price, struck-out price, % off and access length that apply. A course with a
 * valid sale price (whole rupees, 1 to 100000) uses its own terms; anything else
 * falls back to the standard plan, so a bad value can never produce a strange price.
 */
export function planTerms(terms?: CourseTerms | null, base: PlanTerms = BUNDLE_TERMS): PlanTerms {
  const sale = terms?.salePrice;
  if (!isWhole(sale) || sale < 1 || sale > 100000) {
    return { ...base };
  }
  const listRaw = terms?.listPrice;
  const list = isWhole(listRaw) && listRaw >= sale ? listRaw : sale;
  const daysRaw = terms?.accessDays;
  const accessDays = isWhole(daysRaw) && daysRaw >= 1 && daysRaw <= 1095 ? daysRaw : ACCESS_DAYS;
  const offPercent = list > sale ? Math.round(((list - sale) / list) * 100) : 0;
  return { listPrice: list, price: sale, offPercent, accessDays };
}

/** The price of a plan with an optional coupon (the coupon is capped at 30%). */
export function priceFor(
  couponPercent = 0,
  terms?: CourseTerms | null,
  base: PlanTerms = BUNDLE_TERMS,
): PriceBreakdown {
  const plan = planTerms(terms, base);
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
