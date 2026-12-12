import { COURSE_KEY_LABELS, ZENALPHA_CARD } from "./questions";
import { SURVEY_VERSION, type SurveyResult } from "./types";

/** Browser-only helpers (no React). Safe to import anywhere; they do nothing on the server. */

const RESULT_KEY = "surveyResult";

/** Title of the first recommended item, for the old "recommendedCourse" key. */
function headline(r: SurveyResult): string {
  const rec = r.recommendation;
  if (rec.kind === "package") return ZENALPHA_CARD.name;
  const first = rec.primary[0];
  return r.courses.find((c) => c.key === first)?.title ?? COURSE_KEY_LABELS[first].title;
}

/** Writes the versioned result plus the two older keys that login/page.tsx and others read. */
export function saveSurveyResult(r: SurveyResult): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(RESULT_KEY, JSON.stringify(r));
    localStorage.setItem("surveyCompleted", "true");
    localStorage.setItem("recommendedCourse", headline(r));
  } catch {
    /* storage full or blocked: the survey result is a convenience only */
  }
}

/** The saved result, or null when missing, old (ZenZ era) or damaged. */
export function readSurveyResult(): SurveyResult | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(RESULT_KEY);
    if (!raw) return null;
    const r = JSON.parse(raw) as SurveyResult;
    if (r?.v !== SURVEY_VERSION || !r.recommendation || !Array.isArray(r.courses)) return null;
    return r;
  } catch {
    return null;
  }
}

export function clearSurveyResult(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(RESULT_KEY);
    localStorage.removeItem("recommendedCourse");
  } catch {
    /* ignore */
  }
}
