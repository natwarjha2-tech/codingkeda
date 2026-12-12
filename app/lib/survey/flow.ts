import { classBandOf } from "./recommend";
import { EMAIL_RE } from "./validate";
import type { SurveyAnswers } from "./types";

export type QuestionId = "contact" | "class" | "experience" | "language";

export type DraftAnswers = Partial<Pick<SurveyAnswers, "name" | "email" | "classNumber" | "experience" | "language">>;

const contactOk = (a: DraftAnswers) =>
  (a.name ?? "").trim().length >= 2 && EMAIL_RE.test((a.email ?? "").trim());

/** The next question to show, or "done". Pure. */
export function nextQuestion(a: DraftAnswers): QuestionId | "done" {
  if (!contactOk(a)) return "contact";
  if (!a.classNumber) return "class";
  if (classBandOf(a.classNumber) === "1-5") return "done";
  if (!a.experience) return "experience";
  if (a.experience === "new") return "done";
  if (!a.language) return "language";
  return "done";
}

/** All questions on the current path (progress bar and Back button). */
export function questionPath(a: DraftAnswers): QuestionId[] {
  const path: QuestionId[] = ["contact", "class"];
  if (!a.classNumber || classBandOf(a.classNumber) === "1-5") return path;
  path.push("experience");
  if (a.experience && a.experience !== "new") path.push("language");
  return path;
}

/** Clears answers that no longer apply after an earlier answer changed. */
export function pruneAnswers(a: DraftAnswers): DraftAnswers {
  const out = { ...a };
  if (!out.classNumber || classBandOf(out.classNumber) === "1-5") {
    delete out.experience;
    delete out.language;
  } else if (out.experience === "new") {
    delete out.language;
  }
  return out;
}
