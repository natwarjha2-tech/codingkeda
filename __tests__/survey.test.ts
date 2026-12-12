/**
 * Unit tests — POST /api/survey/lead & POST /api/survey/submit
 *
 * Production logic:
 *  - survey/lead  → saves name+email only, NO email sent
 *  - survey/submit → Class 1-5 gets ZenAlpha; Class 6-12 gets individual courses
 *                    by experience and language; sends the recommendation email
 */

import { NextRequest } from "next/server";

// ─── Mocks ────────────────────────────────────────────────────────────────────

jest.mock("@/app/lib/prisma", () => ({
  prisma: {
    surveyLead: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    surveyResponse: {
      create: jest.fn(),
    },
  },
}));

jest.mock("@/app/lib/mail", () => ({
  sendEmail: jest.fn().mockResolvedValue(undefined),
}));

jest.mock("@/app/services/survey-catalog.service", () => ({
  resolveCourses: jest.fn(),
}));

// ─── Imports ──────────────────────────────────────────────────────────────────

import { prisma } from "@/app/lib/prisma";
import { sendEmail } from "@/app/lib/mail";
import { resolveCourses } from "@/app/services/survey-catalog.service";
import { POST as leadPOST } from "@/app/api/survey/lead/route";
import { POST as submitPOST } from "@/app/api/survey/submit/route";

// ─── Typed mock helpers ───────────────────────────────────────────────────────

const mockLeadFindUnique = prisma.surveyLead.findUnique as jest.MockedFunction<
  typeof prisma.surveyLead.findUnique
>;
const mockLeadCreate = prisma.surveyLead.create as jest.MockedFunction<
  typeof prisma.surveyLead.create
>;
const mockResponseCreate = prisma.surveyResponse.create as jest.MockedFunction<
  typeof prisma.surveyResponse.create
>;
const mockSendEmail = sendEmail as jest.MockedFunction<typeof sendEmail>;
const mockResolve = resolveCourses as jest.MockedFunction<typeof resolveCourses>;

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const MOCK_LEAD = {
  id: "lead-uuid-1",
  name: "Arjun",
  email: "arjun@test.com",
  createdAt: new Date(),
};

const MOCK_RESPONSE = {
  id: "resp-uuid-1",
  email: "arjun@test.com",
  answers: {},
  result: "zenalpha",
  createdAt: new Date(),
};

function req(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/survey", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/survey/lead
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /api/survey/lead", () => {
  beforeEach(() => {
    mockSendEmail.mockResolvedValue(undefined);
  });

  it("201 — valid input saves lead and returns leadId", async () => {
    mockLeadFindUnique.mockResolvedValue(null);
    mockLeadCreate.mockResolvedValue(MOCK_LEAD as never);

    const res = await leadPOST(req({ name: "Arjun", email: "arjun@test.com" }));
    const body = await res.json();

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.leadId).toBe("lead-uuid-1");
  });

  it("201 — NO email is sent on lead capture (mentor requirement)", async () => {
    mockLeadFindUnique.mockResolvedValue(null);
    mockLeadCreate.mockResolvedValue(MOCK_LEAD as never);

    await leadPOST(req({ name: "Arjun", email: "arjun@test.com" }));

    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("201 — email is normalised to lowercase", async () => {
    mockLeadFindUnique.mockResolvedValue(null);
    mockLeadCreate.mockResolvedValue(MOCK_LEAD as never);

    await leadPOST(req({ name: "Arjun", email: "ARJUN@TEST.COM" }));

    expect(mockLeadCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ email: "arjun@test.com" }) })
    );
  });

  it("201 — name is trimmed before saving", async () => {
    mockLeadFindUnique.mockResolvedValue(null);
    mockLeadCreate.mockResolvedValue(MOCK_LEAD as never);

    await leadPOST(req({ name: "  Arjun  ", email: "arjun@test.com" }));

    expect(mockLeadCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ name: "Arjun" }) })
    );
  });

  it("409 — duplicate email returns conflict", async () => {
    mockLeadFindUnique.mockResolvedValue(MOCK_LEAD as never);

    const res = await leadPOST(req({ name: "Arjun", email: "arjun@test.com" }));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body.message).toMatch(/already registered/i);
  });

  it("400 — missing name", async () => {
    const res = await leadPOST(req({ email: "arjun@test.com" }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/required/i);
  });

  it("400 — missing email", async () => {
    const res = await leadPOST(req({ name: "Arjun" }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/required/i);
  });

  it("400 — name is only whitespace", async () => {
    const res = await leadPOST(req({ name: "   ", email: "arjun@test.com" }));
    expect(res.status).toBe(400);
  });

  it("400 — invalid email format", async () => {
    const res = await leadPOST(req({ name: "Arjun", email: "not-an-email" }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/invalid email/i);
  });

  it("400 — both fields empty", async () => {
    const res = await leadPOST(req({ name: "", email: "" }));
    expect(res.status).toBe(400);
  });

  it("500 — DB crash returns 500", async () => {
    mockLeadFindUnique.mockResolvedValue(null);
    mockLeadCreate.mockRejectedValue(new Error("DB crash") as never);

    const res = await leadPOST(req({ name: "Arjun", email: "arjun@test.com" }));
    expect(res.status).toBe(500);
  });
});

// ═════════════════════════════════════════════════════════════════════════════
// POST /api/survey/submit
// ═════════════════════════════════════════════════════════════════════════════

describe("POST /api/survey/submit", () => {
  const COURSES = [
    { key: "c_basics", id: "course-c", title: "C Programming Basics", subtitle: "Start with C" },
    { key: "python_basics", id: "course-py", title: "Python Basics", subtitle: "Start with Python" },
  ];

  beforeEach(() => {
    mockSendEmail.mockResolvedValue(undefined);
    mockResponseCreate.mockResolvedValue(MOCK_RESPONSE as never);
    mockResolve.mockResolvedValue(COURSES as never);
  });

  const savedAnswers = () =>
    (mockResponseCreate.mock.calls[0][0] as { data: { answers: Record<string, unknown>; result: string } }).data;

  // ── Class 1-5: ZenAlpha ───────────────────────────────────────────────────

  it("200 — Class 3 recommends ZenAlpha (package) and skips the catalog", async () => {
    const res = await submitPOST(req({ email: "a@test.com", name: "Riya", classNumber: 3 }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.result.recommendation).toMatchObject({ kind: "package", packageId: "zenalpha" });
    expect(body.recommendation.id).toBe("zenalpha");
    expect(mockResolve).not.toHaveBeenCalled();
    expect(savedAnswers().result).toBe("zenalpha");
  });

  it("200 — Class 5 is still ZenAlpha even if experience is sent", async () => {
    const res = await submitPOST(
      req({ email: "a@test.com", name: "Riya", classNumber: 5, experience: "confident", language: "c" })
    );
    expect((await res.json()).result.recommendation.kind).toBe("package");
    expect(savedAnswers().answers.experience).toBeNull();
  });

  // ── Class 6-12: individual courses ────────────────────────────────────────

  it("200 — Class 7 new to coding gets C basics + Python basics", async () => {
    const res = await submitPOST(
      req({ email: "k@test.com", name: "Kabir", classNumber: 7, experience: "new" })
    );
    const body = await res.json();

    expect(body.result.recommendation).toMatchObject({ kind: "courses", primary: ["c_basics", "python_basics"] });
    expect(mockResolve).toHaveBeenCalledWith(["c_basics", "python_basics"]);
    expect(body.result.courses).toHaveLength(2);
    expect(savedAnswers().result).toBe("courses");
  });

  it("200 — Class 11 knows basics + Python gets DSA, Java, Python basics", async () => {
    const res = await submitPOST(
      req({ email: "i@test.com", name: "Isha", classNumber: 11, experience: "basics", language: "python" })
    );
    const body = await res.json();

    expect(body.result.recommendation.primary).toEqual(["dsa", "java", "python_basics"]);
  });

  it("200 — response keeps the old recommendation shape", async () => {
    const res = await submitPOST(req({ email: "c@test.com", name: "Rahul", classNumber: 2 }));
    const body = await res.json();

    expect(body.recommendation).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      tag: expect.any(String),
      description: expect.any(String),
      features: expect.any(Array),
      level: expect.any(String),
    });
    expect(body.responseId).toBe("resp-uuid-1");
  });

  it("200 — still works when no course could be resolved", async () => {
    mockResolve.mockResolvedValue([] as never);
    const res = await submitPOST(
      req({ email: "d@test.com", name: "Ankit", classNumber: 9, experience: "new" })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.result.courses).toEqual([]);
    expect(body.recommendation.id).toBe("courses");
  });

  // ── Old clients ───────────────────────────────────────────────────────────

  it("200 — legacy body with classGroup 4-8 maps to ZenAlpha (never ZenZ)", async () => {
    const res = await submitPOST(
      req({ email: "a@test.com", name: "Arjun", classGroup: "4-8", experience: "Just Starting" })
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.recommendation.id).toBe("zenalpha");
    expect(JSON.stringify(body).toLowerCase()).not.toContain("zenz");
    expect(savedAnswers().answers.legacy).toMatchObject({ classGroup: "4-8" });
  });

  it("200 — legacy body with classGroup 9-12 recommends courses", async () => {
    const res = await submitPOST(
      req({ email: "b@test.com", name: "Priya", classGroup: "9-12", experience: "I Know Basics", interest: "Python" })
    );
    const body = await res.json();

    expect(body.recommendation.id).toBe("courses");
    expect(body.result.recommendation.primary).toEqual(["dsa", "java", "python_basics"]);
  });

  // ── Stored row safety ─────────────────────────────────────────────────────

  it("200 — stores only whitelisted answers with type course_finder", async () => {
    await submitPOST(
      req({
        email: "x@test.com", name: "Hacker", classNumber: 8, experience: "new",
        type: "app_rating", rating: 5, feedback: "fake review", extra: "x",
      })
    );
    const { answers } = savedAnswers();

    expect(answers.type).toBe("course_finder");
    expect(answers).not.toHaveProperty("rating");
    expect(answers).not.toHaveProperty("feedback");
    expect(answers).not.toHaveProperty("extra");
  });

  it("200 — email is normalised to lowercase", async () => {
    await submitPOST(req({ email: "TEST@EXAMPLE.COM", name: "Raj", classNumber: 4 }));

    expect(mockResponseCreate).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ email: "test@example.com" }) })
    );
  });

  // ── Email ─────────────────────────────────────────────────────────────────

  it("200 — email is sent with the recommendation and a login link", async () => {
    await submitPOST(req({ email: "e@test.com", name: "Sneha", classNumber: 4 }));

    expect(mockSendEmail).toHaveBeenCalledWith("e@test.com", expect.stringContaining("ZenAlpha"), expect.any(String));
    expect(mockSendEmail.mock.calls[0][2]).toContain("/login");
  });

  it("200 — email HTML escapes the name", async () => {
    await submitPOST(req({ email: "e@test.com", name: "<script>alert(1)</script>", classNumber: 4 }));

    const html = mockSendEmail.mock.calls[0][2] as string;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;");
  });

  it("200 — email send failure does NOT break the response", async () => {
    mockSendEmail.mockRejectedValueOnce(new Error("SMTP error"));

    const res = await submitPOST(req({ email: "g@test.com", name: "Raj", classNumber: 4 }));
    expect(res.status).toBe(200);
  });

  // ── Validation failures ───────────────────────────────────────────────────

  it("400 — missing email", async () => {
    const res = await submitPOST(req({ name: "Arjun", classNumber: 4 }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/email is required/i);
  });

  it("400 — empty email string", async () => {
    const res = await submitPOST(req({ email: "", name: "Arjun", classNumber: 4 }));
    expect(res.status).toBe(400);
  });

  it("400 — invalid email format", async () => {
    const res = await submitPOST(req({ email: "bad-email", name: "Arjun", classNumber: 4 }));
    expect(res.status).toBe(400);
    expect((await res.json()).message).toMatch(/invalid email/i);
  });

  it("400 — class missing or out of range", async () => {
    expect((await submitPOST(req({ email: "a@test.com", name: "A" }))).status).toBe(400);
    expect((await submitPOST(req({ email: "a@test.com", name: "A", classNumber: 13 }))).status).toBe(400);
    expect((await submitPOST(req({ email: "a@test.com", name: "A", classNumber: 0 }))).status).toBe(400);
  });

  it("400 — Class 6+ without experience, or without language when not new", async () => {
    expect((await submitPOST(req({ email: "a@test.com", name: "A", classNumber: 8 }))).status).toBe(400);
    expect(
      (await submitPOST(req({ email: "a@test.com", name: "A", classNumber: 8, experience: "basics" }))).status
    ).toBe(400);
  });

  it("400 — body that is not JSON, or larger than 4 KB", async () => {
    const bad = new NextRequest("http://localhost/api/survey", { method: "POST", body: "not json" });
    expect((await submitPOST(bad)).status).toBe(400);
    const big = await submitPOST(req({ email: "a@test.com", name: "x".repeat(5000), classNumber: 4 }));
    expect(big.status).toBe(400);
  });

  it("nothing is saved when validation fails", async () => {
    await submitPOST(req({ email: "bad", classNumber: 4 }));
    expect(mockResponseCreate).not.toHaveBeenCalled();
  });

  // ── Server error ──────────────────────────────────────────────────────────

  it("500 — DB crash returns 500", async () => {
    mockResponseCreate.mockRejectedValue(new Error("DB crash") as never);

    const res = await submitPOST(req({ email: "h@test.com", name: "Raj", classNumber: 4 }));
    expect(res.status).toBe(500);
  });
});
