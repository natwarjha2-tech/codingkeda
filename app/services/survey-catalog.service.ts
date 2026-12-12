import { prisma } from "@/app/lib/prisma";
import { COURSE_KEYS, type CourseKey, type ResolvedCourse } from "@/app/lib/survey/types";

/**
 * Maps survey course keys (C, Python, Java, DSA) to real active courses.
 * Read-only: it never writes to the database. Kept in memory for 5 minutes.
 *
 * Order for each key:
 *  1. SiteConfig "survey_course_map" (JSON { key: courseId }), if the course is active and not in ZenAlpha.
 *  2. A title rule over the active, non-ZenAlpha courses.
 *  3. Dropped (the survey then shows the label and a "See all courses" link).
 */

const MAP_KEY = "survey_course_map";
const TTL_MS = 5 * 60_000;

interface CatalogCourse { id: string; title: string; subtitle: string }
interface Catalog { active: CatalogCourse[]; map: Partial<Record<CourseKey, string>> }

let cache: { at: number; catalog: Catalog } | null = null;

const TITLE_RULES: Record<CourseKey, RegExp[]> = {
  python_basics: [/\bpython\b/i],
  c_basics: [/(^|\s)c(\s|$)|\bc\s+(programming|language)\b/i],
  java: [/\bjava\b/i],
  dsa: [/\bdsa\b|data\s+structures?/i],
};
const TITLE_EXCLUDE: Partial<Record<CourseKey, RegExp>> = {
  c_basics: /c\+\+|c#/i,
  java: /javascript/i,
};
const BASICS_HINT = /basic|beginner|intro|fundamental/i;

function parseMap(value: string | null | undefined): Catalog["map"] {
  if (!value) return {};
  try {
    const raw = JSON.parse(value) as Record<string, unknown>;
    const out: Catalog["map"] = {};
    for (const k of COURSE_KEYS) if (typeof raw?.[k] === "string") out[k] = raw[k] as string;
    return out;
  } catch {
    return {};
  }
}

async function loadCatalog(): Promise<Catalog> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.catalog;
  try {
    const [rows, cfg] = await Promise.all([
      prisma.course.findMany({
        where: { isActive: true, inZenAlpha: false },
        orderBy: { createdAt: "asc" },
        select: { id: true, title: true, subtitle: true },
      }),
      prisma.siteConfig.findUnique({ where: { key: MAP_KEY } }),
    ]);
    const catalog: Catalog = { active: rows, map: parseMap(cfg?.value) };
    cache = { at: Date.now(), catalog };
    return catalog;
  } catch {
    // Never fail the survey because of the catalog: last good copy, or nothing.
    return cache?.catalog ?? { active: [], map: {} };
  }
}

function matchByTitle(key: CourseKey, active: CatalogCourse[], used: Set<string>): CatalogCourse | undefined {
  const exclude = TITLE_EXCLUDE[key];
  const matches = active.filter(
    (c) => !used.has(c.id) && TITLE_RULES[key].some((r) => r.test(c.title)) && !(exclude && exclude.test(c.title))
  );
  // Prefer a "basics / beginner / intro" title for the two basics courses.
  if (key === "c_basics" || key === "python_basics") {
    return matches.find((c) => BASICS_HINT.test(c.title)) ?? matches[0];
  }
  return matches[0];
}

/** Real courses for these keys, in the same order. Keys without a course are dropped. */
export async function resolveCourses(keys: CourseKey[]): Promise<ResolvedCourse[]> {
  const { active, map } = await loadCatalog();
  const out: ResolvedCourse[] = [];
  const used = new Set<string>();
  for (const key of keys) {
    const mapped = map[key] ? active.find((c) => c.id === map[key] && !used.has(c.id)) : undefined;
    const course = mapped ?? matchByTitle(key, active, used);
    if (course) {
      used.add(course.id);
      out.push({ key, id: course.id, title: course.title, subtitle: course.subtitle });
    }
  }
  return out;
}

/** Which key maps to which course (for a check page or a test). */
export async function catalogHealth(): Promise<{ key: CourseKey; id: string | null; via: "config" | "title" | "none" }[]> {
  const { active, map } = await loadCatalog();
  const used = new Set<string>();
  return COURSE_KEYS.map((key) => {
    const mapped = map[key] ? active.find((c) => c.id === map[key] && !used.has(c.id)) : undefined;
    const course = mapped ?? matchByTitle(key, active, used);
    if (course) used.add(course.id);
    return { key, id: course?.id ?? null, via: mapped ? ("config" as const) : course ? ("title" as const) : ("none" as const) };
  });
}

/** Test helper: forget the cached catalog. */
export function resetCatalogCache(): void {
  cache = null;
}
