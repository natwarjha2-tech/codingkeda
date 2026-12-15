/**
 * Chat reports: the reasons a student can pick, how serious each one is, and when the support team
 * is emailed. Pure functions (no database, no server imports) so they are easy to test and the
 * server is the only place that decides severity. The app only sends a reason CODE.
 */

export type ReportSeverity = "critical" | "high" | "normal";

export const REPORT_REASONS = [
  { code: "sexual", label: "Sexual or inappropriate content", severity: "critical" },
  { code: "personal_info", label: "Asking for personal details or to meet", severity: "critical" },
  { code: "threat", label: "Threat, violence or self-harm", severity: "critical" },
  { code: "bullying", label: "Bullying or harassment", severity: "high" },
  { code: "abusive", label: "Abusive, hateful or bad language", severity: "high" },
  { code: "spam", label: "Spam or advertising", severity: "normal" },
  { code: "off_topic", label: "Off-topic or wrong answers", severity: "normal" },
  { code: "other", label: "Other", severity: "normal" },
] as const;

export type ReportReasonCode = (typeof REPORT_REASONS)[number]["code"];

/** Notes ("Other" text) are cut to this length. */
export const REPORT_NOTE_MAX = 300;
/** A message reported by this many different students is emailed even if every reason is "normal". */
export const REPORT_THRESHOLD = 3;

const BY_CODE = new Map<string, (typeof REPORT_REASONS)[number]>(REPORT_REASONS.map((r) => [r.code, r]));

export function isReasonCode(v: unknown): v is ReportReasonCode {
  return typeof v === "string" && BY_CODE.has(v);
}

export function reasonLabel(code: string | null | undefined): string {
  return (code && BY_CODE.get(code)?.label) || "Not given";
}

export function severityFor(code: string | null | undefined): ReportSeverity {
  return (code && BY_CODE.get(code)?.severity) || "normal";
}

const RANK: Record<ReportSeverity, number> = { normal: 0, high: 1, critical: 2 };

export function maxSeverity(list: ReportSeverity[]): ReportSeverity {
  return list.reduce<ReportSeverity>((a, b) => (RANK[b] > RANK[a] ? b : a), "normal");
}

/** A report about a teacher or instructor is one level more serious (they talk to many children). */
export function bumpForStaff(sev: ReportSeverity, senderRole: string | null | undefined): ReportSeverity {
  if (senderRole !== "teacher" && senderRole !== "instructor") return sev;
  return sev === "normal" ? "high" : "critical";
}

export type EscalationLevel = "critical" | "high" | "threshold";

/**
 * Which escalation levels apply to the reports a message has now.
 * critical: any critical report. high: any high report. threshold: THRESHOLD different students.
 * (One report per student per message is enforced by the database, so the count is the count of students.)
 */
export function escalationLevels(severities: ReportSeverity[]): EscalationLevel[] {
  const levels: EscalationLevel[] = [];
  if (severities.includes("critical")) levels.push("critical");
  if (severities.includes("high")) levels.push("high");
  if (severities.length >= REPORT_THRESHOLD) levels.push("threshold");
  return levels;
}

/** The email subject tag for the most serious level. */
export function subjectTag(levels: EscalationLevel[]): string {
  if (levels.includes("critical")) return "[CRITICAL]";
  if (levels.includes("high")) return "[HIGH]";
  return "[Report]";
}

/** Account type shown to the support team, from the student's date of birth. */
export function accountTypeLabel(isMinor: boolean | null): string {
  if (isMinor === true) return "Under 18";
  if (isMinor === false) return "18 or above";
  return "Unknown (treat as under 18)";
}

/** Escape text before it goes into an email's HTML (chat text is written by users). */
export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
