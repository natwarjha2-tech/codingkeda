/**
 * Weekly parent report — the EMAIL copy. Pure helpers (no database).
 *
 * The email shows exactly the same facts as the WhatsApp message: it is built
 * from the same values (`buildTemplateParams` in weekly-report.ts), so the two
 * channels can never disagree.
 *
 * Env:
 *   WEEKLY_REPORT_EMAIL_ENABLED       "true" → emails are really sent. Anything else → dry run
 *                                     (nothing sent, nothing written). Default: dry run.
 *   WEEKLY_REPORT_EMAIL_DAILY_LIMIT   max report emails per rolling 24 hours (default 300).
 *                                     Mail goes out through Gmail SMTP: a Gmail account may send
 *                                     about 500 emails a day (Google Workspace: 2,000), counted
 *                                     over a rolling 24 hours, and an account over the limit can't
 *                                     send ANY email for up to 24 hours (login and parent codes too).
 *                                     The default leaves room for those. The rest go on the next run.
 */
import { mailConfigured } from "@/app/lib/mail";
import { LEGAL } from "@/app/lib/legal";

export function emailReportSettings() {
  const limit = Math.floor(Number(process.env.WEEKLY_REPORT_EMAIL_DAILY_LIMIT));
  const configured = mailConfigured();
  const enabled = String(process.env.WEEKLY_REPORT_EMAIL_ENABLED ?? "").toLowerCase() === "true";
  return {
    configured,
    enabled,
    /** Emails really go out only when switched on AND the mail server is set up. */
    live: enabled && configured,
    dailyLimit: Number.isFinite(limit) && limit > 0 ? limit : 300,
  };
}

const esc = (v: string) =>
  String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));

/** The rows of the report, in the same order as the WhatsApp message. `p` = buildTemplateParams(). */
function rows(p: string[]): [string, string, string][] {
  return [
    ["⏱️", "Learning time", p[3]],
    ["📅", "Active days", p[4]],
    ["✅", "Lessons done", p[5]],
    ["💻", "Exercises solved", p[6]],
    ["📝", "Quizzes", p[7]],
    ["🪙", "Rewards", p[8]],
  ];
}

export function reportEmailSubject(p: string[]): string {
  return `Weekly learning report for ${p[1]} (${p[2]})`;
}

/**
 * HTML + plain-text email for one parent.
 * `unsubscribeUrl` opens the page where the parent can stop the weekly report.
 */
export function renderReportEmail(p: string[], unsubscribeUrl: string): { subject: string; html: string; text: string } {
  const controlsUrl = `${LEGAL.site}/parent/controls`;
  const rowHtml = rows(p)
    .map(([icon, label, value]) => `
      <tr>
        <td style="padding:10px 12px;border-bottom:1px solid #eef0f5;width:34px;font-size:18px;vertical-align:top">${icon}</td>
        <td style="padding:10px 0;border-bottom:1px solid #eef0f5;vertical-align:top">
          <div style="font-size:12px;color:#64748b;font-weight:600">${esc(label)}</div>
          <div style="font-size:15px;color:#0f172a;font-weight:700;margin-top:2px">${esc(value)}</div>
        </td>
      </tr>`)
    .join("");

  const html = `
  <div style="background:#f5f3ff;padding:24px 12px;font-family:Arial,Helvetica,sans-serif">
    <div style="max-width:560px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e9e5ff">
      <div style="background:#6c47ff;padding:20px 24px;color:#ffffff">
        <div style="font-size:20px;font-weight:800">📊 Weekly Learning Report</div>
        <div style="font-size:13px;opacity:0.9;margin-top:4px">${esc(p[2])}</div>
      </div>
      <div style="padding:20px 24px;color:#0f172a">
        <p style="margin:0 0 14px;font-size:15px">Hello ${esc(p[0])}, here is the CodingKida report for <b>${esc(p[1])}</b> (${esc(p[2])}).</p>
        <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${rowHtml}</table>
        <div style="margin:18px 0 0;padding:14px 16px;background:#f5f3ff;border-radius:12px;font-size:14px;line-height:1.5">💬 ${esc(p[9])}</div>
        <p style="margin:18px 0 0;font-size:14px">See course progress and the full report in the CodingKida app.</p>
        <p style="margin:6px 0 0;font-size:14px">Team CodingKida · <a href="${LEGAL.site}" style="color:#6c47ff">www.codingkida.com</a></p>
      </div>
      <div style="padding:14px 24px;background:#fafafa;border-top:1px solid #eef0f5;font-size:12px;color:#64748b;line-height:1.5">
        You get this email because weekly progress reports were switched on for your child on CodingKida.
        <a href="${esc(unsubscribeUrl)}" style="color:#6c47ff">Stop weekly reports</a> ·
        <a href="${controlsUrl}" style="color:#6c47ff">Parent controls</a>
      </div>
    </div>
  </div>`;

  const text = [
    "Weekly Learning Report",
    "",
    `Hello ${p[0]}, here is the CodingKida report for ${p[1]} (${p[2]}).`,
    "",
    ...rows(p).map(([, label, value]) => `${label}: ${value}`),
    "",
    p[9],
    "",
    "See course progress and the full report in the CodingKida app.",
    "Team CodingKida · www.codingkida.com",
    "",
    `Stop weekly reports: ${unsubscribeUrl}`,
    `Parent controls: ${controlsUrl}`,
  ].join("\n");

  return { subject: reportEmailSubject(p), html, text };
}
