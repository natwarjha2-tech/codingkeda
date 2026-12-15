/**
 * Unit tests — chat report rules (app/lib/chat-report-rules.ts) and the support email
 * (app/lib/chat-report-email.ts). Pure functions: nothing is mocked and no database is touched.
 */
import {
  REPORT_REASONS,
  REPORT_THRESHOLD,
  accountTypeLabel,
  bumpForStaff,
  escalationLevels,
  escapeHtml,
  isReasonCode,
  maxSeverity,
  severityFor,
  subjectTag,
} from "@/app/lib/chat-report-rules";
import { buildEscalationEmail } from "@/app/lib/chat-report-email";

describe("severity from the reason", () => {
  it.each([
    ["sexual", "critical"],
    ["personal_info", "critical"],
    ["threat", "critical"],
    ["bullying", "high"],
    ["abusive", "high"],
    ["spam", "normal"],
    ["off_topic", "normal"],
    ["other", "normal"],
  ])("%s is %s", (code, sev) => {
    expect(severityFor(code)).toBe(sev);
  });

  it("an unknown or missing reason is normal", () => {
    expect(severityFor("made_up")).toBe("normal");
    expect(severityFor(null)).toBe("normal");
  });

  it("every reason has a unique code", () => {
    const codes = REPORT_REASONS.map((r) => r.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes.every((c) => isReasonCode(c))).toBe(true);
  });

  it("a report about a teacher is one level more serious", () => {
    expect(bumpForStaff("normal", "instructor")).toBe("high");
    expect(bumpForStaff("high", "teacher")).toBe("critical");
    expect(bumpForStaff("normal", "student")).toBe("normal");
  });

  it("maxSeverity picks the most serious", () => {
    expect(maxSeverity(["normal", "high", "normal"])).toBe("high");
    expect(maxSeverity([])).toBe("normal");
  });
});

describe("when the support team is emailed", () => {
  it("one normal report: no email", () => {
    expect(escalationLevels(["normal"])).toEqual([]);
  });

  it("a critical report: email at the first report", () => {
    expect(escalationLevels(["critical"])).toEqual(["critical"]);
  });

  it("a high report: email at the first report", () => {
    expect(escalationLevels(["high"])).toEqual(["high"]);
  });

  it("three different students, all normal: threshold email", () => {
    expect(REPORT_THRESHOLD).toBe(3);
    expect(escalationLevels(["normal", "normal"])).toEqual([]);
    expect(escalationLevels(["normal", "normal", "normal"])).toEqual(["threshold"]);
  });

  it("critical + threshold together", () => {
    expect(escalationLevels(["critical", "normal", "normal"])).toEqual(["critical", "threshold"]);
  });

  it("subject tag follows the most serious level", () => {
    expect(subjectTag(["threshold", "critical"])).toBe("[CRITICAL]");
    expect(subjectTag(["high"])).toBe("[HIGH]");
    expect(subjectTag(["threshold"])).toBe("[Report]");
  });
});

describe("account type", () => {
  it("labels", () => {
    expect(accountTypeLabel(true)).toBe("Under 18");
    expect(accountTypeLabel(false)).toBe("18 or above");
    expect(accountTypeLabel(null)).toMatch(/Unknown/);
  });
});

describe("the support email", () => {
  const base = {
    levels: ["critical" as const],
    kind: "live" as const,
    messageId: "m1",
    reportCount: 1,
    messageText: "<script>alert(1)</script> hello",
    messageTime: "2027-01-02T03:04:05.000Z",
    contextLine: "Live class: Loops (Python)",
    sender: {
      id: "u1", name: "<b>Bad</b>", email: "kid@example.com", role: "student", accountType: "Under 18",
      parent: { name: "Parent", email: "p@example.com", phone: "9999999999" },
    },
    reports: [{ reasonCode: "sexual", severity: "critical" as const, note: "<img src=x onerror=1>", createdAt: "2027-01-02T03:05:00.000Z" }],
    otherReportsAgainstUser: 2,
  };

  it("escapes everything a user wrote", () => {
    const { html } = buildEscalationEmail(base);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).not.toContain("<b>Bad</b>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("has the details support asked for", () => {
    const { subject, html } = buildEscalationEmail(base);
    expect(subject).toContain("[CRITICAL]");
    expect(html).toContain("Under 18");
    expect(html).toContain("Total reports");
    expect(html).toContain("kid@example.com");
    expect(html).toContain("9999999999");
    expect(html).toContain("Sexual or inappropriate content");
  });

  it("escapeHtml handles quotes and empty values", () => {
    expect(escapeHtml(`"a" & 'b'`)).toBe("&quot;a&quot; &amp; &#39;b&#39;");
    expect(escapeHtml(null)).toBe("");
  });
});
