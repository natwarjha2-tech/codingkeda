import { ZENALPHA_NAME } from "@/app/lib/pricing";
import type { ClassNumber, CourseKey, ExperienceLevel, LanguageChoice } from "./types";

/** Single source of truth for survey text (used by the modal, result cards and email). */

export const CLASS_CHOICES: { value: ClassNumber; label: string }[] = (
  [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as ClassNumber[]
).map((value) => ({ value, label: `Class ${value}` }));

export const EXPERIENCE_CHOICES: { value: ExperienceLevel; label: string; desc: string; emoji: string }[] = [
  { value: "new", label: "I'm new to coding", desc: "I have never written code", emoji: "🚀" },
  { value: "little", label: "I know a little", desc: "I tried print, variables or Scratch", emoji: "🌱" },
  { value: "basics", label: "I know the basics", desc: "I can use if/else, loops and functions", emoji: "💻" },
  { value: "confident", label: "I'm confident", desc: "I have solved many problems and want more", emoji: "⚡" },
];

export const LANGUAGE_CHOICES: { value: LanguageChoice; label: string; desc: string; emoji: string }[] = [
  { value: "c", label: "C", desc: "The base of programming", emoji: "🔤" },
  { value: "python", label: "Python", desc: "Easy and popular", emoji: "🐍" },
  { value: "not_sure", label: "Not sure yet", desc: "Help me choose", emoji: "🤔" },
];

/** The only bundle. Subjects match the ZenAlpha plan on the payment page. */
export const ZENALPHA_CARD = {
  id: "zenalpha",
  name: ZENALPHA_NAME,
  tag: "For Class 1–5",
  emoji: "⚡",
  desc: "Fundamentals for young learners: four subjects, one plan.",
  subjects: ["AI", "Green Technology", "Cyber Safety", "Robotics"],
  ctaHref: "/payment", // no courseId = ZenAlpha
} as const;

/** Display fallback when a CourseKey cannot be matched to a real course. */
export const COURSE_KEY_LABELS: Record<CourseKey, { title: string; desc: string; emoji: string }> = {
  c_basics: { title: "C Programming (Basics)", desc: "How computers think, step by step", emoji: "🔤" },
  python_basics: { title: "Python Programming (Basics)", desc: "An easy, readable first language", emoji: "🐍" },
  java: { title: "Java Programming", desc: "Object-oriented programming", emoji: "☕" },
  dsa: { title: "Data Structures & Algorithms", desc: "Problem solving for exams and jobs", emoji: "🧠" },
};
