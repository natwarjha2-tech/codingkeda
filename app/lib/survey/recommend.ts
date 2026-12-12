import {
  COURSE_KEYS,
  type ClassBand,
  type ClassNumber,
  type CourseKey,
  type ReasonCode,
  type Recommendation,
  type SurveyAnswers,
} from "./types";

export function classBandOf(n: ClassNumber): ClassBand {
  if (n <= 5) return "1-5";
  if (n <= 8) return "6-8";
  if (n <= 10) return "9-10";
  return "11-12";
}

function courses(primary: CourseKey[], later: CourseKey[], reason: ReasonCode): Recommendation {
  return { kind: "courses", primary, later: later.filter((k) => !primary.includes(k)), reason };
}

/**
 * Pure rules (same input, same output). Class 1-5 gets ZenAlpha; every
 * other student gets individually-sold courses by experience and language.
 * `answers` must come from parseSurveyInput (experience/language present
 * when required); missing values are treated safely anyway.
 */
export function recommend(a: SurveyAnswers): Recommendation {
  if (a.classBand === "1-5") {
    return { kind: "package", packageId: "zenalpha", reason: "class_1_5_fundamentals" };
  }

  const young = a.classBand === "6-8";
  const lang = a.language ?? "not_sure";
  const pick: CourseKey =
    lang === "c" ? "c_basics" : lang === "python" ? "python_basics" : young ? "python_basics" : "c_basics";
  const other: CourseKey = pick === "c_basics" ? "python_basics" : "c_basics";

  switch (a.experience) {
    case "little":
      return lang === "not_sure"
        ? courses([pick, other], [], "little_experience")
        : courses([pick], [other], "little_experience");
    case "basics":
      return young
        ? courses(["java", pick], ["dsa"], "knows_basics")
        : courses(["dsa", "java", pick], [], "knows_basics");
    case "confident":
      return young
        ? courses(["java", "dsa"], [], "confident_coder")
        : courses(["dsa", "java"], lang === "not_sure" ? [] : [pick], "confident_coder");
    case "new":
    default:
      return courses(["c_basics", "python_basics"], [], "new_to_coding");
  }
}

/** Every CourseKey the rules can return (used by the coverage test). */
export function reachableCourseKeys(): Set<CourseKey> {
  const out = new Set<CourseKey>();
  const bands: ClassBand[] = ["6-8", "9-10", "11-12"];
  const levels = ["new", "little", "basics", "confident"] as const;
  const langs = ["c", "python", "not_sure"] as const;
  for (const classBand of bands) {
    for (const experience of levels) {
      for (const language of langs) {
        const r = recommend({ name: "", email: "", classNumber: null, classBand, experience, language });
        if (r.kind === "courses") [...r.primary, ...r.later].forEach((k) => out.add(k));
      }
    }
  }
  return new Set(COURSE_KEYS.filter((k) => out.has(k)));
}
