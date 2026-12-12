/**
 * Course Finder survey: shared types. Pure TypeScript, browser-safe
 * (no prisma, no fetch, no React), like app/lib/pricing.ts.
 */

export const SURVEY_VERSION = 2 as const;

/** Exact class 1..12. Stored so bands can change later without losing data. */
export type ClassNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** Bands used by the rules. Derived from ClassNumber. */
export type ClassBand = "1-5" | "6-8" | "9-10" | "11-12";

/** Coding experience, only asked for Class 6-12. */
export type ExperienceLevel = "new" | "little" | "basics" | "confident";

/** Language the student knows or wants to continue in (asked when level is not "new"). */
export type LanguageChoice = "c" | "python" | "not_sure";

/** Stable keys for individually-sold courses. Real DB ids are resolved on the server. */
export type CourseKey = "c_basics" | "python_basics" | "java" | "dsa";

export const COURSE_KEYS: readonly CourseKey[] = ["c_basics", "python_basics", "java", "dsa"];

export type ReasonCode =
  | "class_1_5_fundamentals"
  | "new_to_coding"
  | "little_experience"
  | "knows_basics"
  | "confident_coder";

export interface SurveyAnswers {
  name: string;
  email: string;
  /** null only for legacy clients that sent a class range. */
  classNumber: ClassNumber | null;
  classBand: ClassBand;
  /** null when not asked (Class 1-5). */
  experience: ExperienceLevel | null;
  /** null when not asked. */
  language: LanguageChoice | null;
  /** Raw old-client values, kept for history only. */
  legacy?: { classGroup?: string; experience?: string; interest?: string };
}

export type Recommendation =
  | { kind: "package"; packageId: "zenalpha"; reason: ReasonCode }
  | { kind: "courses"; primary: CourseKey[]; later: CourseKey[]; reason: ReasonCode };

/** A real course found in the database for a CourseKey. */
export interface ResolvedCourse {
  key: CourseKey;
  id: string;
  title: string;
  subtitle: string;
}

/** What the server sends back to the browser (and what is saved in localStorage). */
export interface SurveyResult {
  v: typeof SURVEY_VERSION;
  classBand: ClassBand;
  recommendation: Recommendation;
  courses: ResolvedCourse[];
}
