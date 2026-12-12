/**
 * Giving access after a paid plan.
 *
 *  - ZenAlpha: every active course marked "Include in ZenAlpha".
 *  - Single subject: that one course.
 *
 * Access lasts ACCESS_DAYS (3 months), or the access length set on the course
 * itself (Course.accessDays, used by the live C and DSA courses). Buying again
 * while access is still on adds that time to the current end date (no days are
 * lost). Access that never ends (older purchases, free/admin enrolments) is never
 * shortened.
 */
import { prisma } from "@/app/lib/prisma";
import { ACCESS_DAYS, LIVE_TERMS, planTerms, ownTerms, type PlanId } from "@/app/lib/pricing";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Active courses in the ZenAlpha plan. */
export async function zenAlphaCourses(): Promise<{ id: string; title: string }[]> {
  return prisma.course.findMany({
    where: { inZenAlpha: true, isActive: true },
    select: { id: true, title: true },
    orderBy: { createdAt: "asc" },
  });
}

/** New end date for one course: `days` from now, or from the current end if it is later. */
function nextEnd(current: Date | null | undefined, now: Date, days: number): Date {
  const base = current && current.getTime() > now.getTime() ? current : now;
  return new Date(base.getTime() + days * DAY_MS);
}

/** Give (or extend) access to these courses. Returns the new end date. */
export async function grantPlanAccess(
  userId: string,
  courseIds: string[],
  source: PlanId,
  now: Date = new Date(),
): Promise<Date | null> {
  let latest: Date | null = null;
  for (const courseId of courseIds) {
    const existing = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId, courseId } },
      select: { expiresAt: true, source: true },
    });
    // Lifetime access (no end date) stays lifetime.
    if (existing && !existing.expiresAt) continue;

    // A course sold on its own terms keeps the access length set on that course.
    // ZenAlpha (several courses in one payment) always uses the standard length.
    // The live plan (live C / live DSA) lasts LIVE_TERMS.accessDays (1 year).
    let days = ACCESS_DAYS;
    if (source === "live") {
      days = LIVE_TERMS.accessDays;
    } else if (source === "course") {
      const sold = await prisma.course.findUnique({
        where: { id: courseId },
        select: { title: true, salePrice: true, listPrice: true, accessDays: true },
      });
      days = planTerms(ownTerms(sold)).accessDays;
    }

    // Never turn a live plan that is still on into a recorded-only one.
    const keepLive = source !== "live" && existing?.source === "live" && !!existing.expiresAt && existing.expiresAt > now;
    const newSource = keepLive ? "live" : source;

    const end = nextEnd(existing?.expiresAt, now, days);
    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId, courseId } },
      update: { expiresAt: end, source: newSource },
      create: { userId, courseId, expiresAt: end, source: newSource },
    });
    if (!latest || end > latest) latest = end;
  }
  return latest;
}
