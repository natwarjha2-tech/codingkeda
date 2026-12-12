import { classBandOf } from "./recommend";
import type { ClassBand, ClassNumber, ExperienceLevel, LanguageChoice, SurveyAnswers } from "./types";

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_EMAIL = 254;
const MAX_NAME = 80;

const EXPERIENCES: readonly ExperienceLevel[] = ["new", "little", "basics", "confident"];
const LANGUAGES: readonly LanguageChoice[] = ["c", "python", "not_sure"];

export type ParseResult = { ok: true; value: SurveyAnswers } | { ok: false; message: string };

const isObject = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);

/** Trim, drop control characters, cap the length. */
function cleanText(x: unknown, max: number): string {
  if (typeof x !== "string") return "";
  // eslint-disable-next-line no-control-regex
  return x.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

/** Old class ranges: "1-3" and "4-8" fall inside Class 1-5 handling (ZenAlpha); "9-12" starts at 9-10. */
const LEGACY_BAND: Record<string, ClassBand> = { "1-3": "1-5", "4-8": "1-5", "9-12": "9-10" };

const LEGACY_EXPERIENCE: Record<string, ExperienceLevel> = {
  "just starting": "new",
  "i know basics": "basics",
  "ready for advanced": "confident",
};

/** Maps old labels/ranges to the new model. Unknown values fall back to the safest choice. */
export function fromLegacy(classGroup?: string, experience?: string, interest?: string) {
  const classBand = LEGACY_BAND[String(classGroup ?? "")] ?? null;
  const exp = LEGACY_EXPERIENCE[String(experience ?? "").trim().toLowerCase()] ?? "new";
  const i = String(interest ?? "").trim().toLowerCase();
  const language: LanguageChoice = i === "python" ? "python" : i === "c++" || i === "c" ? "c" : "not_sure";
  return { classNumber: null as ClassNumber | null, classBand, experience: exp, language };
}

/** Accepts v2 bodies and the old { classGroup, experience, interest } body. Never throws. */
export function parseSurveyInput(body: unknown): ParseResult {
  if (!isObject(body)) return { ok: false, message: "Invalid request." };

  const email = cleanText(body.email, MAX_EMAIL + 1).toLowerCase();
  if (!email) return { ok: false, message: "Email is required." };
  if (email.length > MAX_EMAIL || !EMAIL_RE.test(email)) return { ok: false, message: "Invalid email format." };
  const name = cleanText(body.name, MAX_NAME);

  // Legacy client: class range instead of an exact class.
  if (body.classNumber === undefined && body.classGroup !== undefined) {
    const l = fromLegacy(
      cleanText(body.classGroup, 10),
      cleanText(body.experience, 40),
      cleanText(body.interest, 40)
    );
    if (!l.classBand) return { ok: false, message: "Please select your class." };
    const isYoung = l.classBand === "1-5";
    return {
      ok: true,
      value: {
        name,
        email,
        classNumber: null,
        classBand: l.classBand,
        experience: isYoung ? null : l.experience,
        language: isYoung || l.experience === "new" ? null : l.language,
        legacy: {
          classGroup: cleanText(body.classGroup, 10),
          experience: cleanText(body.experience, 40) || undefined,
          interest: cleanText(body.interest, 40) || undefined,
        },
      },
    };
  }

  const n = body.classNumber;
  if (typeof n !== "number" || !Number.isInteger(n) || n < 1 || n > 12) {
    return { ok: false, message: "Please select your class." };
  }
  const classNumber = n as ClassNumber;
  const classBand = classBandOf(classNumber);
  if (classBand === "1-5") {
    return { ok: true, value: { name, email, classNumber, classBand, experience: null, language: null } };
  }

  const experience = EXPERIENCES.find((e) => e === body.experience);
  if (!experience) return { ok: false, message: "Please tell us how much coding you know." };
  if (experience === "new") {
    return { ok: true, value: { name, email, classNumber, classBand, experience, language: null } };
  }
  const language = LANGUAGES.find((l) => l === body.language);
  if (!language) return { ok: false, message: "Please choose a language." };
  return { ok: true, value: { name, email, classNumber, classBand, experience, language } };
}
