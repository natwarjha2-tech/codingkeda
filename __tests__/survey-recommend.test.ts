/**
 * Unit tests: pure survey rules (app/lib/survey/*). No database, no network.
 */

import { classBandOf, recommend, reachableCourseKeys } from "@/app/lib/survey/recommend";
import { nextQuestion, questionPath, pruneAnswers } from "@/app/lib/survey/flow";
import { parseSurveyInput, fromLegacy } from "@/app/lib/survey/validate";
import { buildRecommendationEmail } from "@/app/lib/survey/email";
import { CLASS_CHOICES, EXPERIENCE_CHOICES, LANGUAGE_CHOICES, ZENALPHA_CARD, COURSE_KEY_LABELS } from "@/app/lib/survey/questions";
import { COURSE_KEYS, type ClassNumber, type ExperienceLevel, type LanguageChoice, type SurveyAnswers } from "@/app/lib/survey/types";

const ans = (
  classNumber: ClassNumber,
  experience: ExperienceLevel | null = null,
  language: LanguageChoice | null = null
): SurveyAnswers => ({ name: "A", email: "a@test.com", classNumber, classBand: classBandOf(classNumber), experience, language });

const primary = (a: SurveyAnswers) => {
  const r = recommend(a);
  if (r.kind !== "courses") throw new Error("expected courses");
  return r;
};

describe("classBandOf", () => {
  it.each([
    [1, "1-5"], [5, "1-5"], [6, "6-8"], [8, "6-8"], [9, "9-10"], [10, "9-10"], [11, "11-12"], [12, "11-12"],
  ])("class %i -> %s", (n, band) => {
    expect(classBandOf(n as ClassNumber)).toBe(band);
  });
});

describe("recommend", () => {
  it("Class 1-5 always gets ZenAlpha", () => {
    for (const n of [1, 2, 3, 4, 5] as ClassNumber[]) {
      expect(recommend(ans(n))).toMatchObject({ kind: "package", packageId: "zenalpha" });
    }
  });

  it("Class 6-12 never gets a package", () => {
    for (const n of [6, 7, 8, 9, 10, 11, 12] as ClassNumber[]) {
      for (const e of ["new", "little", "basics", "confident"] as const) {
        expect(recommend(ans(n, e, "not_sure")).kind).toBe("courses");
      }
    }
  });

  it("new to coding: C basics + Python basics for every band", () => {
    for (const n of [6, 9, 12] as ClassNumber[]) {
      expect(primary(ans(n, "new")).primary).toEqual(["c_basics", "python_basics"]);
    }
  });

  it("little + chosen language: that basics course first, the other later", () => {
    expect(primary(ans(7, "little", "c"))).toMatchObject({ primary: ["c_basics"], later: ["python_basics"] });
    expect(primary(ans(7, "little", "python"))).toMatchObject({ primary: ["python_basics"], later: ["c_basics"] });
  });

  it("little + not sure: Python first for Class 6-8, C first from Class 9", () => {
    expect(primary(ans(7, "little", "not_sure")).primary).toEqual(["python_basics", "c_basics"]);
    expect(primary(ans(10, "little", "not_sure")).primary).toEqual(["c_basics", "python_basics"]);
  });

  it("basics, Class 9+: DSA + Java + chosen language", () => {
    expect(primary(ans(9, "basics", "python")).primary).toEqual(["dsa", "java", "python_basics"]);
    expect(primary(ans(12, "basics", "c")).primary).toEqual(["dsa", "java", "c_basics"]);
  });

  it("basics, Class 6-8: DSA is only a next step", () => {
    expect(primary(ans(8, "basics", "python"))).toMatchObject({ primary: ["java", "python_basics"], later: ["dsa"] });
  });

  it("confident: DSA in the main list only from Class 9", () => {
    expect(primary(ans(7, "confident", "c")).primary).toEqual(["java", "dsa"]);
    expect(primary(ans(11, "confident", "c"))).toMatchObject({ primary: ["dsa", "java"], later: ["c_basics"] });
    expect(primary(ans(11, "confident", "not_sure")).later).toEqual([]);
  });

  it("never repeats a course between primary and later, and primary is never empty", () => {
    for (const n of [6, 8, 9, 10, 11, 12] as ClassNumber[]) {
      for (const e of ["new", "little", "basics", "confident"] as const) {
        for (const l of ["c", "python", "not_sure"] as const) {
          const r = primary(ans(n, e, l));
          expect(r.primary.length).toBeGreaterThan(0);
          expect(r.primary.filter((k) => r.later.includes(k))).toEqual([]);
          expect(new Set(r.primary).size).toBe(r.primary.length);
        }
      }
    }
  });

  it("is pure: same input, same output, input not changed", () => {
    const a = ans(11, "basics", "python");
    const copy = structuredClone(a);
    expect(recommend(a)).toEqual(recommend(copy));
    expect(a).toEqual(copy);
  });

  it("every individually-sold course is reachable", () => {
    expect([...reachableCourseKeys()].sort()).toEqual([...COURSE_KEYS].sort());
  });

  it("no output mentions ZenZ", () => {
    const all = JSON.stringify([CLASS_CHOICES, EXPERIENCE_CHOICES, LANGUAGE_CHOICES, ZENALPHA_CARD, COURSE_KEY_LABELS]);
    expect(all.toLowerCase()).not.toContain("zenz");
  });
});

describe("flow", () => {
  const contact = { name: "Aarav", email: "a@test.com" };

  it("asks contact, then class", () => {
    expect(nextQuestion({})).toBe("contact");
    expect(nextQuestion({ name: "A", email: "a@test.com" })).toBe("contact");
    expect(nextQuestion(contact)).toBe("class");
  });

  it("Class 1-5 is done after the class question", () => {
    expect(nextQuestion({ ...contact, classNumber: 3 })).toBe("done");
    expect(questionPath({ ...contact, classNumber: 3 })).toEqual(["contact", "class"]);
  });

  it("Class 6+ asks experience, then language unless new", () => {
    expect(nextQuestion({ ...contact, classNumber: 8 })).toBe("experience");
    expect(nextQuestion({ ...contact, classNumber: 8, experience: "new" })).toBe("done");
    expect(nextQuestion({ ...contact, classNumber: 8, experience: "basics" })).toBe("language");
    expect(nextQuestion({ ...contact, classNumber: 8, experience: "basics", language: "c" })).toBe("done");
    expect(questionPath({ ...contact, classNumber: 8, experience: "basics" })).toEqual(["contact", "class", "experience", "language"]);
  });

  it("pruneAnswers clears answers that no longer apply", () => {
    expect(pruneAnswers({ ...contact, classNumber: 3, experience: "basics", language: "c" })).toEqual({ ...contact, classNumber: 3 });
    expect(pruneAnswers({ ...contact, classNumber: 8, experience: "new", language: "c" })).toEqual({ ...contact, classNumber: 8, experience: "new" });
  });
});

describe("parseSurveyInput", () => {
  const base = { email: " A@Test.com ", name: "  Aarav  " };

  it("accepts a valid v2 body and normalises it", () => {
    const r = parseSurveyInput({ ...base, classNumber: 11, experience: "basics", language: "python" });
    expect(r).toMatchObject({ ok: true, value: { email: "a@test.com", name: "Aarav", classBand: "11-12", experience: "basics", language: "python" } });
  });

  it("drops unknown fields", () => {
    const r = parseSurveyInput({ ...base, classNumber: 3, type: "app_rating", rating: 5 });
    expect(r.ok && Object.keys(r.value)).not.toContain("type");
    expect(r.ok && Object.keys(r.value)).not.toContain("rating");
  });

  it("language is ignored for new coders and experience for Class 1-5", () => {
    const a = parseSurveyInput({ ...base, classNumber: 7, experience: "new", language: "c" });
    expect(a.ok && a.value.language).toBeNull();
    const b = parseSurveyInput({ ...base, classNumber: 2, experience: "basics", language: "c" });
    expect(b.ok && b.value.experience).toBeNull();
  });

  it("rejects bad input with the old messages", () => {
    expect(parseSurveyInput({ classNumber: 3 })).toEqual({ ok: false, message: "Email is required." });
    expect(parseSurveyInput({ email: "nope", classNumber: 3 })).toEqual({ ok: false, message: "Invalid email format." });
    expect(parseSurveyInput({ ...base, classNumber: 3.5 }).ok).toBe(false);
    expect(parseSurveyInput({ ...base, classNumber: "3" }).ok).toBe(false);
  });

  it("never throws on garbage", () => {
    for (const x of [null, undefined, 5, "x", [], {}, { email: {} }, { email: "a@b.co", classNumber: {} }]) {
      expect(() => parseSurveyInput(x)).not.toThrow();
    }
  });

  it("caps the name at 80 characters and strips control characters", () => {
    const r = parseSurveyInput({ email: "a@test.com", name: "x".repeat(200) + "\u0000", classNumber: 3 });
    expect(r.ok && r.value.name.length).toBe(80);
  });

  it("maps legacy bodies", () => {
    expect(fromLegacy("1-3")).toMatchObject({ classBand: "1-5" });
    expect(fromLegacy("4-8")).toMatchObject({ classBand: "1-5" });
    expect(fromLegacy("9-12", "Ready for Advanced", "C++")).toMatchObject({ classBand: "9-10", experience: "confident", language: "c" });
    expect(parseSurveyInput({ email: "a@test.com", classGroup: "5-6" }).ok).toBe(false);
  });
});

describe("buildRecommendationEmail", () => {
  it("escapes the name and course text, and links real courses", () => {
    const { html, subject } = buildRecommendationEmail({
      firstName: "<b>x</b>",
      rec: { kind: "courses", primary: ["java"], later: [], reason: "knows_basics" },
      courses: [{ key: "java", id: "c1", title: "Java <i>", subtitle: "a & b" }],
      baseUrl: "https://example.com",
    });
    expect(html).not.toContain("<b>x</b>");
    expect(html).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(html).toContain("Java &lt;i&gt;");
    expect(html).toContain("https://example.com/courses/c1");
    expect(subject.toLowerCase()).not.toContain("zenz");
  });

  it("falls back to the label and /courses when a course is not resolved", () => {
    const { html } = buildRecommendationEmail({
      firstName: "A",
      rec: { kind: "courses", primary: ["dsa"], later: [], reason: "knows_basics" },
      courses: [],
      baseUrl: "https://example.com",
    });
    expect(html).toContain(COURSE_KEY_LABELS.dsa.title.replace("&", "&amp;"));
    expect(html).toContain("https://example.com/courses");
  });

  it("package email names ZenAlpha and its 4 subjects", () => {
    const { html, subject } = buildRecommendationEmail({
      firstName: "A",
      rec: { kind: "package", packageId: "zenalpha", reason: "class_1_5_fundamentals" },
      courses: [],
      baseUrl: "https://example.com",
    });
    expect(subject).toContain("ZenAlpha");
    for (const s of ZENALPHA_CARD.subjects) expect(html).toContain(s);
  });
});
