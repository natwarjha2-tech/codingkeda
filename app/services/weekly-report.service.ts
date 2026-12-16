/**
 * Weekly parent report on WhatsApp AND email — business logic for the admin routes.
 *
 * Who gets it: students whose parent consented (ParentReportConsent), not already
 * sent that week. One consent covers both channels; each channel is sent on its own:
 *  - WhatsApp: to the parent number that was verified with a code. Small batches,
 *    stops at the daily limit Meta allows (WHATSAPP_DAILY_LIMIT, default 250/24 h).
 *  - Email: only to the parent email that was verified with a code. One at a time, stops at
 *    WEEKLY_REPORT_EMAIL_DAILY_LIMIT per rolling 24 h (see weekly-report-email.ts).
 * A failure or dry run on one channel never stops the other. A student with no
 * activity still gets a short, polite note so the parent knows.
 *
 * DRY RUN (default, per channel): nothing is sent and NOTHING IS WRITTEN — the plan
 * is only computed and returned.
 */
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { Prisma } from "@prisma/client";
import {
  isDryRun, isTestMode, maskNumber, normalizeWhatsAppNumber, sendWhatsAppTemplate, sendWhatsAppText,
  testAllowlist, testAsText, waSettings,
} from "@/app/lib/whatsapp";
import {
  buildTemplateParams, chunk, emptyStats, hasActivity, renderPreviewText, reportWeekFor, statsFromDays,
  type ReportWeek, type WeekStats,
} from "@/app/lib/weekly-report";
import { emailReportSettings, renderReportEmail } from "@/app/lib/weekly-report-email";
import { reportUnsubscribeApiUrl, reportUnsubscribePageUrl, reportUnsubscribeToken } from "@/app/lib/report-unsubscribe";
import { sendEmailChecked } from "@/app/lib/mail";
import { isValidEmail } from "@/app/lib/validation";
import { emptyDay } from "@/app/lib/day-activity";
import { loadDayActivity } from "@/app/services/day-activity.service";

export interface PlanItem {
  userId: string;
  studentName: string;
  parentName: string | null;
  to: string | null; // normalized, digits only — NEVER returned to the browser
  stats: WeekStats;
  params: string[];
  state: "ready" | "no_number" | "not_verified" | "inactive" | "already_sent" | "failed";
  /** Verified parent email, lower-cased — NEVER returned to the browser. */
  email: string | null;
  emailState: "ready" | "no_email" | "not_verified" | "no_consent" | "already_sent" | "failed";
}

export interface Plan {
  week: ReportWeek;
  consented: number;
  items: PlanItem[];
  /** False when the email send log can't be read (then no email is sent in this run). */
  emailLogOk: boolean;
}

const normEmail = (v?: string | null) => String(v ?? "").trim().toLowerCase();

const DB_CHUNK = 1500;

/** Everything needed to know who would get what this week. Read-only. */
export async function buildPlan(now: Date = new Date(), opts: { retryFailed?: boolean } = {}): Promise<Plan> {
  const week = reportWeekFor(now);

  const testMode = isTestMode();
  let ids: string[];
  if (testMode) {
    // TEST MODE: only students whose parent number is on the test allow-list
    // (numbers Meta already verified in its dashboard). Everyone else is ignored.
    const last10s = testAllowlist().map((n) => n.slice(-10));
    const rows = last10s.length
      ? await prisma.$queryRaw<{ userId: string }[]>`
          SELECT "userId" FROM "Student"
          WHERE right(regexp_replace(coalesce("parentContact", ''), '\D', '', 'g'), 10) IN (${Prisma.join(last10s)})`
      : [];
    ids = rows.map((r) => r.userId);
  } else {
    const consented = await prisma.parentReportConsent.findMany({ where: { consent: true }, select: { userId: true } });
    ids = consented.map((c) => c.userId);
  }

  const students: {
    userId: string; name: string | null; studentName: string | null; parentName: string | null;
    parentContact: string | null; parentEmail: string | null;
  }[] = [];
  // Verified parent numbers: only a code that was REALLY delivered on WhatsApp counts.
  const verified = new Map<string, string>(); // userId -> verified normalized number
  // Verified parent emails (the parent typed the code sent to that email).
  const verifiedEmails = new Map<string, string>(); // userId -> verified lower-cased email
  // Students whose parent agreed to the report. Outside test mode `ids` already are exactly these.
  const consentedIds = new Set<string>(testMode ? [] : ids);
  const stats = new Map<string, WeekStats>();

  for (const part of chunk(ids, DB_CHUNK)) {
    const [st, ver, totalRows, byUser, emailVer, testConsent] = await Promise.all([
      prisma.student.findMany({
        where: { userId: { in: part } },
        select: { userId: true, name: true, studentName: true, parentName: true, parentContact: true, parentEmail: true },
      }),
      prisma.parentPhoneVerification.findMany({
        where: { userId: { in: part }, live: true, verifiedPhone: { not: null } },
        select: { userId: true, verifiedPhone: true },
      }),
      prisma.userCoins.findMany({
        where: { userId: { in: part } },
        select: { userId: true, totalCoins: true },
      }),
      // The SAME daily activity the student sees when tapping a day in My Report.
      loadDayActivity(part, week.dates),
      prisma.parentConsent.findMany({
        where: { userId: { in: part }, verifiedEmail: { not: null } },
        select: { userId: true, verifiedEmail: true },
      }),
      // Test mode skips consent for WhatsApp test numbers only. Email always needs real consent.
      testMode
        ? prisma.parentReportConsent.findMany({ where: { userId: { in: part }, consent: true }, select: { userId: true } })
        : Promise.resolve([] as { userId: string }[]),
    ]);

    students.push(...st);
    for (const v of ver) if (v.verifiedPhone) verified.set(v.userId, v.verifiedPhone);
    for (const v of emailVer) if (v.verifiedEmail) verifiedEmails.set(v.userId, normEmail(v.verifiedEmail));
    for (const c of testConsent) consentedIds.add(c.userId);
    const coinTotals = new Map(totalRows.map((t) => [t.userId, t.totalCoins]));
    for (const userId of part) {
      const byDate = byUser.get(userId);
      const days = week.dates.map((d) => byDate?.get(d) ?? emptyDay(d));
      stats.set(userId, statsFromDays(days, coinTotals.get(userId) ?? 0));
    }
  }

  const logs = await prisma.weeklyReportLog.findMany({
    where: { weekStart: week.start },
    select: { userId: true, status: true },
  });
  // Test mode may re-send the same week as often as you like.
  const sentSet = new Set(testMode ? [] : logs.filter((l) => l.status === "sent").map((l) => l.userId));
  // A failed send is set aside (so one run never loops on it); "Retry failed" brings it back.
  const failedSet = new Set(logs.filter((l) => l.status === "failed").map((l) => l.userId));

  // Email has its own log, so the two channels never block each other. If the table
  // can't be read (e.g. not migrated yet), email is skipped this run; WhatsApp goes on as before.
  let emailLogOk = true;
  let emailLogs: { userId: string; status: string }[] = [];
  try {
    emailLogs = await prisma.weeklyReportEmailLog.findMany({ where: { weekStart: week.start }, select: { userId: true, status: true } });
  } catch (err) {
    emailLogOk = false;
    logger.error("weekly-report", "email_log_unavailable", { error: err instanceof Error ? err.message : "unknown" });
  }
  const emailSent = new Set(emailLogs.filter((l) => l.status === "sent").map((l) => l.userId));
  const emailFailed = new Set(emailLogs.filter((l) => l.status === "failed").map((l) => l.userId));

  const items: PlanItem[] = students.map((s) => {
    const st = stats.get(s.userId) ?? emptyStats();
    const studentName = (s.studentName || s.name || "Student").trim();
    const to = normalizeWhatsAppNumber(s.parentContact);
    let state: PlanItem["state"] = "ready";
    if (sentSet.has(s.userId)) state = "already_sent";
    else if (!to) state = "no_number";
    // The number on the profile must be the one the parent verified (editing it un-verifies).
    else if (!testMode && verified.get(s.userId) !== to) state = "not_verified";
    // A student with no activity still gets a (polite) report, so the parent knows.
    else if (!testMode && failedSet.has(s.userId) && !opts.retryFailed) state = "failed";

    // Email goes ONLY to a parent email that the parent verified with a code, so a wrong or
    // made-up address typed on the profile never receives a child's report (editing it un-verifies).
    const profileEmail = normEmail(s.parentEmail);
    const email = profileEmail && isValidEmail(profileEmail) ? profileEmail : null;
    let emailState: PlanItem["emailState"] = "ready";
    if (emailSent.has(s.userId)) emailState = "already_sent";
    else if (!email) emailState = "no_email";
    else if (!consentedIds.has(s.userId)) emailState = "no_consent";
    else if (verifiedEmails.get(s.userId) !== email) emailState = "not_verified";
    else if (emailFailed.has(s.userId) && !opts.retryFailed) emailState = "failed";

    return {
      userId: s.userId, studentName, parentName: s.parentName?.trim() || null, to, stats: st,
      params: buildTemplateParams({ parentName: s.parentName, studentName, week, stats: st }),
      state, email, emailState,
    };
  });

  return { week, consented: ids.length, items, emailLogOk };
}

export function summarize(plan: Plan) {
  const count = (state: PlanItem["state"]) => plan.items.filter((i) => i.state === state).length;
  const countEmail = (state: PlanItem["emailState"]) => plan.items.filter((i) => i.emailState === state).length;
  return {
    consented: plan.consented,
    ready: count("ready"),
    noNumber: count("no_number"),
    notVerified: count("not_verified"),
    // Informational: ready to send, but with no activity (the parent gets a gentle reminder).
    inactive: plan.items.filter((i) => i.state === "ready" && !hasActivity(i.stats)).length,
    alreadySent: count("already_sent"),
    failed: count("failed"),
    email: {
      ready: countEmail("ready"),
      noEmail: countEmail("no_email"),
      notVerified: countEmail("not_verified"),
      noConsent: countEmail("no_consent"),
      alreadySent: countEmail("already_sent"),
      failed: countEmail("failed"),
    },
  };
}

/** Admin preview (no phone numbers leave the server in full). */
export async function previewWeeklyReports(now: Date = new Date()) {
  const plan = await buildPlan(now);
  const samples = plan.items
    .filter((i) => i.state === "ready")
    .slice(0, 3)
    .map((i) => ({ studentName: i.studentName, to: i.to ? maskNumber(i.to) : null, params: i.params, text: renderPreviewText(i.params) }));
  const recentFailures = await prisma.weeklyReportLog.findMany({
    where: { weekStart: plan.week.start, status: "failed" },
    orderBy: { updatedAt: "desc" },
    take: 20,
    select: { userId: true, error: true, toLast4: true, updatedAt: true },
  });
  return {
    week: { start: plan.week.start, label: plan.week.label },
    autoEnabled: await getAutoEnabled(),
    settings: waSettings(),
    emailSettings: { ...emailReportSettings(), logReady: plan.emailLogOk },
    totals: summarize(plan),
    samples,
    recentFailures,
  };
}

async function sendOne(item: PlanItem, weekStart: string): Promise<{ ok: boolean; error?: string }> {
  // Test mode can send the real report text as a plain message (no template needed).
  const r = testAsText()
    ? await sendWhatsAppText(item.to as string, renderPreviewText(item.params))
    : await sendWhatsAppTemplate(item.to as string, item.params);
  const last4 = (item.to as string).slice(-4);
  await prisma.weeklyReportLog.upsert({
    where: { userId_weekStart: { userId: item.userId, weekStart } },
    create: {
      userId: item.userId, weekStart, status: r.ok ? "sent" : "failed",
      error: r.ok ? null : r.error.slice(0, 300), waMessageId: r.ok ? r.id : null, toLast4: last4,
    },
    update: { status: r.ok ? "sent" : "failed", error: r.ok ? null : r.error.slice(0, 300), waMessageId: r.ok ? r.id : null, toLast4: last4 },
  });
  return r.ok ? { ok: true } : { ok: false, error: r.error };
}

/** One report email. The parent's address is never written to the log. */
async function sendOneEmail(item: PlanItem, weekStart: string): Promise<{ ok: boolean; error?: string }> {
  const email = item.email as string;
  const token = reportUnsubscribeToken(item.userId, email);
  const mail = renderReportEmail(item.params, reportUnsubscribePageUrl(token));
  const ok = await sendEmailChecked(email, mail.subject, mail.html, undefined, {
    text: mail.text,
    // One-click unsubscribe (RFC 8058): mail apps show an "Unsubscribe" button that POSTs here.
    headers: {
      "List-Unsubscribe": `<${reportUnsubscribeApiUrl(token)}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  });
  const error = ok ? null : "The mail server did not accept the email.";
  await prisma.weeklyReportEmailLog.upsert({
    where: { userId_weekStart: { userId: item.userId, weekStart } },
    create: { userId: item.userId, weekStart, status: ok ? "sent" : "failed", error },
    update: { status: ok ? "sent" : "failed", error },
  });
  return ok ? { ok: true } : { ok: false, error: error as string };
}

type Failures = { studentName: string; error: string }[];

/**
 * The email part of one batch. One email at a time (no bursts through Gmail SMTP)
 * and never more than the 24-hour limit; the rest go out on the next run.
 */
async function sendEmailBatch(plan: Plan, limit: number, now: Date) {
  const settings = emailReportSettings();
  const live = settings.live && plan.emailLogOk;
  const ready = plan.items.filter((i) => i.emailState === "ready");

  let sentLast24h = 0;
  if (plan.emailLogOk) {
    const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    sentLast24h = await prisma.weeklyReportEmailLog.count({ where: { status: "sent", updatedAt: { gte: since } } });
  }
  const capLeft = Math.max(0, settings.dailyLimit - sentLast24h);
  const take = Math.max(0, Math.min(limit, capLeft, ready.length));
  const base = { live, enabled: settings.enabled, configured: settings.configured, logReady: plan.emailLogOk, dailyLimit: settings.dailyLimit };

  if (!live) {
    return {
      ...base, wouldSend: take, remaining: Math.max(0, ready.length - take), sent: 0, failed: 0,
      capReached: capLeft === 0 && ready.length > 0, failures: [] as Failures,
    };
  }

  const batch = ready.slice(0, take);
  let sent = 0;
  const failures: Failures = [];
  for (const it of batch) {
    const r = await sendOneEmail(it, plan.week.start);
    if (r.ok) sent += 1;
    else failures.push({ studentName: it.studentName, error: r.error || "failed" });
  }
  if (batch.length) logger.info("weekly-report", "email_batch_done", { week: plan.week.start, attempted: batch.length, sent, failed: failures.length });

  const remaining = Math.max(0, ready.length - batch.length);
  return {
    ...base, wouldSend: 0, remaining, sent, failed: failures.length,
    capReached: capLeft - batch.length <= 0 && remaining > 0, failures,
  };
}

/**
 * Send up to `limit` reports (one batch) on each channel. The admin page calls
 * this repeatedly until nothing remains or the limits are reached. The top-level
 * fields are the WhatsApp result (unchanged); `email` is the email result.
 */
export async function sendWeeklyReportBatch(limit: number, opts: { retryFailed?: boolean; now?: Date } = {}) {
  const now = opts.now ?? new Date();
  const plan = await buildPlan(now, { retryFailed: opts.retryFailed });
  const totals = summarize(plan);
  // Each channel on its own: an error in one must not stop the other.
  const [whatsapp, email] = await Promise.all([
    sendWhatsAppBatch(plan, limit, now),
    sendEmailBatch(plan, limit, now).catch((err) => {
      logger.error("weekly-report", "email_batch_error", { error: err instanceof Error ? err.message : "unknown" });
      const s = emailReportSettings();
      return {
        live: false, enabled: s.enabled, configured: s.configured, logReady: plan.emailLogOk, dailyLimit: s.dailyLimit,
        wouldSend: 0, remaining: 0, sent: 0, failed: 0, capReached: false, failures: [] as Failures,
      };
    }),
  ]);
  return { ...whatsapp, week: plan.week.label, totals, email };
}

/** The WhatsApp part of one batch (the original weekly-report sending, unchanged). */
async function sendWhatsAppBatch(plan: Plan, limit: number, now: Date) {
  const settings = waSettings();
  const ready = plan.items.filter((i) => i.state === "ready");

  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const sentLast24h = await prisma.weeklyReportLog.count({ where: { status: "sent", createdAt: { gte: since } } });
  const capLeft = Math.max(0, settings.dailyLimit - sentLast24h);
  const take = Math.max(0, Math.min(limit, capLeft, ready.length));

  if (isDryRun() || !settings.configured) {
    return {
      dryRun: true, configured: settings.configured,
      wouldSend: take, remaining: Math.max(0, ready.length - take), sent: 0, failed: 0, capReached: capLeft === 0 && ready.length > 0, failures: [] as Failures,
    };
  }

  const batch = ready.slice(0, take);
  let sent = 0;
  const failures: Failures = [];
  // Small concurrency keeps us well under Meta's throughput limits.
  for (const group of chunk(batch, 5)) {
    const results = await Promise.all(group.map((it) => sendOne(it, plan.week.start)));
    results.forEach((r, i) => {
      if (r.ok) sent += 1;
      else failures.push({ studentName: group[i].studentName, error: r.error || "failed" });
    });
  }
  logger.info("weekly-report", "batch_done", { week: plan.week.start, attempted: batch.length, sent, failed: failures.length });

  // Everything in this batch (sent or failed) leaves the "ready" list, so the page can't loop on a failure.
  const remaining = Math.max(0, ready.length - batch.length);
  return {
    dryRun: false, configured: true,
    wouldSend: 0, remaining, sent, failed: failures.length, capReached: capLeft - batch.length <= 0 && remaining > 0, failures,
  };
}

/** One message to a specific number — to check the setup works (super-admin only). */
export async function sendTestMessage(rawNumber: string, studentName = "Aarav") {
  const to = normalizeWhatsAppNumber(rawNumber);
  if (!to) return { ok: false as const, error: "That doesn't look like a valid phone number." };
  const week = reportWeekFor();
  const params = buildTemplateParams({
    parentName: "Parent", studentName, week,
    stats: {
      minutes: 215, activeDays: 4, activeDayNames: ["Mon", "Tue", "Thu", "Sat"],
      lessons: [{ title: "Variables", date: "10 Nov" }, { title: "Loops", date: "12 Nov" }],
      exercises: [{ title: "Print a pattern", date: "12 Nov" }],
      quizzes: [{ title: "Loops", date: "12 Nov", correct: 8, total: 10 }],
      badges: [{ title: "Master (Loops)", date: "12 Nov" }],
      coinsWeek: 7, coinsTotal: 140,
    },
  });
  if (isDryRun() || !waSettings().configured) {
    return { ok: true as const, dryRun: true as const, to: maskNumber(to), text: renderPreviewText(params) };
  }
  const r = testAsText()
    ? await sendWhatsAppText(to, renderPreviewText(params))
    : await sendWhatsAppTemplate(to, params);
  return r.ok
    ? { ok: true as const, dryRun: false as const, to: maskNumber(to), text: renderPreviewText(params) }
    : { ok: false as const, error: r.error };
}

// ── Consent ─────────────────────────────────────────────────────────────────
export async function getParentReportConsent(userId: string): Promise<boolean> {
  try {
    const c = await prisma.parentReportConsent.findUnique({ where: { userId }, select: { consent: true } });
    return !!c?.consent;
  } catch {
    return false; // table not migrated yet → treated as "no consent", never breaks the profile
  }
}

export async function setParentReportConsent(userId: string, consent: boolean, source = "app") {
  await prisma.parentReportConsent.upsert({
    where: { userId },
    create: { userId, consent, source },
    update: { consent, source },
  });
}

/** A parent replied STOP on WhatsApp → withdraw consent for every student with that number. */
export async function optOutByNumber(waNumber: string): Promise<number> {
  const last10 = waNumber.replace(/\D/g, "").slice(-10);
  if (last10.length < 10) return 0;
  const rows = await prisma.$queryRaw<{ userId: string }[]>`
    SELECT "userId" FROM "Student"
    WHERE right(regexp_replace(coalesce("parentContact", ''), '\D', '', 'g'), 10) = ${last10}`;
  for (const r of rows) await setParentReportConsent(r.userId, false, "whatsapp_stop");
  return rows.length;
}

// ── Automatic weekly run ────────────────────────────────────────────────────
// A cron job on the server calls POST /api/cron/weekly-reports (see that route).
// This on/off switch lives in the existing SiteConfig table (no new table).
const AUTO_KEY = "weekly_report_auto";

export async function getAutoEnabled(): Promise<boolean> {
  try {
    const row = await prisma.siteConfig.findUnique({ where: { key: AUTO_KEY } });
    return row?.value === "on";
  } catch {
    return false;
  }
}

export async function setAutoEnabled(on: boolean): Promise<void> {
  await prisma.siteConfig.upsert({
    where: { key: AUTO_KEY },
    create: { key: AUTO_KEY, value: on ? "on" : "off" },
    update: { value: on ? "on" : "off" },
  });
}

let autoRunning = false; // one automatic run at a time (the app runs as a single PM2 process)

export type AutoRunResult =
  | { skipped: "auto_off" | "already_running" }
  | { skipped: "dry_run"; wouldSend: number; week: string }
  | {
      skipped?: undefined; week: string; sent: number; failed: number; remaining: number; capReached: boolean;
      email: { sent: number; failed: number; remaining: number; capReached: boolean };
    };

/**
 * Send every ready report (verified + consenting parents), batch by batch, on
 * both channels, stopping at each channel's limit (WhatsApp: Meta's daily limit,
 * email: the 24-hour email limit). Safe to call repeatedly: a parent who already got
 * this week's report is skipped, and a run that hit a limit simply continues on
 * the next call. The top-level numbers are WhatsApp (as before); `email` is email.
 */
export async function runAutomaticWeeklyReports(now: Date = new Date()): Promise<AutoRunResult> {
  if (autoRunning) return { skipped: "already_running" };
  if (!(await getAutoEnabled())) return { skipped: "auto_off" };
  autoRunning = true;
  try {
    let sent = 0;
    let failed = 0;
    let emailSent = 0;
    let emailFailed = 0;
    let last: Awaited<ReturnType<typeof sendWeeklyReportBatch>> | null = null;
    for (let round = 0; round < 400; round++) {
      last = await sendWeeklyReportBatch(50, { now });
      // Nothing can go out on either channel yet.
      if (last.dryRun && !last.email.live) return { skipped: "dry_run", wouldSend: last.wouldSend + last.remaining, week: last.week };
      if (!last.dryRun) { sent += last.sent; failed += last.failed; }
      emailSent += last.email.sent;
      emailFailed += last.email.failed;
      const whatsappMore = !last.dryRun && !last.capReached && last.remaining > 0 && last.sent + last.failed > 0;
      const emailMore = last.email.live && !last.email.capReached && last.email.remaining > 0 && last.email.sent + last.email.failed > 0;
      if (!whatsappMore && !emailMore) break;
    }
    const email = {
      sent: emailSent, failed: emailFailed,
      remaining: last?.email.remaining ?? 0, capReached: !!last?.email.capReached,
    };
    const remaining = last && !last.dryRun ? last.remaining : 0;
    logger.info("weekly-report", "auto_run_done", { week: last?.week, sent, failed, remaining, email });
    return { week: last?.week ?? "", sent, failed, remaining, capReached: !!last && !last.dryRun && last.capReached, email };
  } finally {
    autoRunning = false;
  }
}
