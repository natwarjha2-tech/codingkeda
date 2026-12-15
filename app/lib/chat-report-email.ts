/**
 * The email the support team gets when a chat message needs a look (see chat-report-rules.ts).
 * All text that comes from users (the message, notes, names) is escaped: it is shown in an email
 * client as HTML, so it must never be able to inject markup.
 */
import { LEGAL } from "@/app/lib/legal";
import {
  EscalationLevel,
  ReportSeverity,
  escapeHtml as esc,
  reasonLabel,
  subjectTag,
} from "@/app/lib/chat-report-rules";

export interface EscalationEmailData {
  levels: EscalationLevel[];
  kind: "live" | "lesson";
  messageId: string;
  reportCount: number;
  messageText: string;
  messageTime: string | null;
  contextLine: string; // e.g. "Live class: Loops (Python)" or "Lesson: Loops (Python)"
  sender: {
    id: string;
    name: string;
    email: string;
    role: string;
    accountType: string; // "Under 18" | "18 or above" | "Unknown (treat as under 18)"
    parent: { name: string; email: string; phone: string } | null;
  };
  reports: { reasonCode: string | null; severity: ReportSeverity; note: string; createdAt: string }[];
  otherReportsAgainstUser: number;
}

const LEVEL_TEXT: Record<EscalationLevel, string> = {
  critical: "a serious reason was reported",
  high: "a high-priority reason was reported",
  threshold: "several students reported it",
};

const row = (label: string, value: string) =>
  `<tr><td style="padding:4px 12px 4px 0;color:#6b7280;vertical-align:top">${esc(label)}</td><td style="padding:4px 0">${value}</td></tr>`;

export function buildEscalationEmail(d: EscalationEmailData): { subject: string; html: string } {
  const tag = subjectTag(d.levels);
  const subject = `${tag} CodingKida chat report: ${d.reportCount} report${d.reportCount === 1 ? "" : "s"} on one ${d.kind === "live" ? "live class" : "lesson"} message`;

  const why = d.levels.map((l) => LEVEL_TEXT[l]).join("; ");

  const reasonCounts = new Map<string, number>();
  for (const r of d.reports) reasonCounts.set(reasonLabel(r.reasonCode), (reasonCounts.get(reasonLabel(r.reasonCode)) ?? 0) + 1);
  const reasons = [...reasonCounts.entries()].map(([label, n]) => `${esc(label)} (${n})`).join(", ");

  const notes = d.reports.filter((r) => r.note.trim());
  const parent = d.sender.parent
    ? row("Parent / guardian", `${esc(d.sender.parent.name || "-")} · ${esc(d.sender.parent.email || "-")} · ${esc(d.sender.parent.phone || "-")}`)
    : "";

  const html = `
  <div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#111827;max-width:640px">
    <h2 style="margin:0 0 4px">${esc(tag)} Chat message reported</h2>
    <p style="margin:0 0 12px;color:#6b7280">Why you got this: ${esc(why)}. Please review it within 24 hours.</p>

    <h3 style="margin:16px 0 4px">Reported message</h3>
    <div style="background:#f3f4f6;border-radius:8px;padding:10px;white-space:pre-wrap">${esc(d.messageText)}</div>
    <table style="margin-top:6px">
      ${row("Where", esc(d.contextLine))}
      ${row("Sent at", esc(d.messageTime ?? "-"))}
      ${row("Message id", esc(d.messageId))}
    </table>

    <h3 style="margin:16px 0 4px">Owner of the message</h3>
    <table>
      ${row("Name", esc(d.sender.name || "-"))}
      ${row("Email", esc(d.sender.email || "-"))}
      ${row("Role in chat", esc(d.sender.role))}
      ${row("Account type", `<b>${esc(d.sender.accountType)}</b>`)}
      ${parent}
      ${row("User id", esc(d.sender.id))}
      ${row("Other reports on this user", String(d.otherReportsAgainstUser))}
    </table>

    <h3 style="margin:16px 0 4px">Reports on this message</h3>
    <table>
      ${row("Total reports", `<b>${d.reportCount}</b>`)}
      ${row("Reasons", reasons || "-")}
    </table>
    ${
      notes.length
        ? `<p style="margin:8px 0 2px;color:#6b7280">Notes written by students:</p><ul style="margin:0;padding-left:18px">${notes
            .map((n) => `<li>${esc(n.note)}</li>`)
            .join("")}</ul>`
        : ""
    }

    <p style="margin:18px 0 0"><a href="${esc(LEGAL.site)}/admin/chat-reports">Open the chat reports page</a> (super-admin) to review, mute or dismiss.</p>
    <p style="margin:8px 0 0;color:#6b7280;font-size:12px">This email is for the support team only. It contains a child's chat message and contact details. Do not forward it.</p>
  </div>`;

  return { subject, html };
}
