import { prisma } from "@/app/lib/prisma";

/**
 * Data for the public home page. Read-only, and kept in memory for 5 minutes
 * so the home page does not hit the database on every visit.
 */

export interface HomeCourse {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  color: string;
  icon: string;
  rating: number;
  totalHours: number;
  lessonCount: number;
  studentCount: number;
  /** Total video time, from the stored lesson durations (same as /api/courses). */
  totalDurationSeconds: number;
  quizCount: number;
  exerciseCount: number;
  hasCert: boolean;
  inZenAlpha: boolean;
}

/** Stored lesson duration → seconds. Accepts "109", "1:49" and "1:02:03"; unset values count as 0. */
function durToSeconds(d: string | null | undefined): number {
  const s = String(d ?? "").trim();
  if (!s || s === "00:00" || s === "0") return 0;
  if (!s.includes(":")) { const n = parseInt(s, 10); return Number.isNaN(n) ? 0 : n; }
  const p = s.split(":").map((x) => parseInt(x, 10));
  if (p.some((n) => Number.isNaN(n))) return 0;
  if (p.length === 3) return p[0] * 3600 + p[1] * 60 + p[2];
  if (p.length === 2) return p[0] * 60 + p[1];
  return p[0] || 0;
}

const TTL_MS = 5 * 60_000;
let cache: { at: number; courses: HomeCourse[] } | null = null;
let studentsCache: { at: number; n: number } | null = null;

/**
 * Real number of students: different people enrolled in at least one active
 * course. One student in 3 courses counts once. Guests (free-trial accounts)
 * and admins are not counted. Cached 5 minutes like the rest of the home page,
 * so it goes up on its own as new students enroll.
 */
export async function getEnrolledStudentCount(): Promise<number> {
  if (studentsCache && Date.now() - studentsCache.at < TTL_MS) return studentsCache.n;
  try {
    const n = await prisma.user.count({
      where: {
        role: { notIn: ["guest", "admin", "super-admin"] },
        enrollments: { some: { course: { isActive: true } } },
      },
    });
    studentsCache = { at: Date.now(), n };
    return n;
  } catch {
    return studentsCache?.n ?? 0;
  }
}

export async function getHomeCourses(): Promise<HomeCourse[]> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.courses;
  try {
    const rows = await prisma.course.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true, title: true, subtitle: true, category: true, color: true, icon: true,
        rating: true, totalHours: true, hasCert: true, inZenAlpha: true,
        _count: { select: { enrollments: true } },
        modules: { select: { lessons: { select: { duration: true, _count: { select: { quizzes: true, exercises: true } } } } } },
      },
    });
    const courses: HomeCourse[] = rows.map((c) => {
      const lessons = c.modules.flatMap((m) => m.lessons);
      return {
        id: c.id,
        title: c.title,
        subtitle: c.subtitle,
        category: c.category,
        color: c.color,
        icon: c.icon,
        rating: c.rating,
        totalHours: c.totalHours,
        lessonCount: lessons.length,
        studentCount: c._count.enrollments,
        totalDurationSeconds: lessons.reduce((s, l) => s + durToSeconds(l.duration), 0),
        quizCount: lessons.reduce((s, l) => s + l._count.quizzes, 0),
        exerciseCount: lessons.reduce((s, l) => s + l._count.exercises, 0),
        hasCert: c.hasCert,
        inZenAlpha: c.inZenAlpha,
      };
    });
    cache = { at: Date.now(), courses };
    return courses;
  } catch {
    // Never break the home page because of the database: show the last good list, or none.
    return cache?.courses ?? [];
  }
}

// ── Public course detail (safe fields only: no video URLs, notes or files) ──

export interface PublicCourse extends HomeCourse {
  instructor: string;
  institute: string;
  /** This course's own sale terms (null = the standard plan). */
  salePrice: number | null;
  listPrice: number | null;
  accessDays: number | null;
  modules: {
    id: string; title: string;
    lessons: { id: string; title: string; duration: string; isFree: boolean }[];
    /** Study material names only (no file links): shown locked on the public page. */
    materials: { id: string; title: string; fileType: string }[];
  }[];
  quizCount: number;
  exerciseCount: number;
  /** Final course test, if the course has one (sizes only; no questions or answers). */
  finalTest: { questions: number; passPercent: number; timeLimitMin: number } | null;
}

const detailCache = new Map<string, { at: number; course: PublicCourse | null }>();

export async function getPublicCourse(id: string): Promise<PublicCourse | null> {
  if (!id || id.length > 64) return null;
  const hit = detailCache.get(id);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.course;
  try {
    const c = await prisma.course.findFirst({
      where: { id, isActive: true },
      select: {
        id: true, title: true, subtitle: true, category: true, color: true, icon: true,
        rating: true, totalHours: true, hasCert: true, inZenAlpha: true, instructor: true, institute: true,
        salePrice: true, listPrice: true, accessDays: true,
        _count: { select: { enrollments: true } },
        modules: {
          orderBy: { order: "asc" },
          select: {
            id: true, title: true,
            lessons: {
              orderBy: { order: "asc" },
              select: { id: true, title: true, duration: true, isFree: true, _count: { select: { quizzes: true, exercises: true } } },
            },
            materials: { orderBy: { order: "asc" }, select: { id: true, title: true, fileType: true } },
          },
        },
      },
    });
    let course: PublicCourse | null = null;
    if (c) {
      const lessons = c.modules.flatMap((m) => m.lessons);
      const ft = await prisma.finalTest
        .findUnique({ where: { courseId: c.id }, select: { quizIds: true, passPercent: true, timeLimitMin: true } })
        .catch(() => null);
      const ftQuestions = ft && Array.isArray(ft.quizIds) ? ft.quizIds.length : 0;
      course = {
        id: c.id, title: c.title, subtitle: c.subtitle, category: c.category, color: c.color, icon: c.icon,
        rating: c.rating, totalHours: c.totalHours, hasCert: c.hasCert, inZenAlpha: c.inZenAlpha,
        instructor: c.instructor, institute: c.institute,
        salePrice: c.salePrice, listPrice: c.listPrice, accessDays: c.accessDays,
        lessonCount: lessons.length,
        studentCount: c._count.enrollments,
        totalDurationSeconds: lessons.reduce((s, l) => s + durToSeconds(l.duration), 0),
        quizCount: lessons.reduce((s, l) => s + l._count.quizzes, 0),
        exerciseCount: lessons.reduce((s, l) => s + l._count.exercises, 0),
        finalTest: ft && ftQuestions > 0 ? { questions: ftQuestions, passPercent: ft.passPercent, timeLimitMin: ft.timeLimitMin } : null,
        modules: c.modules.map((m) => ({
          id: m.id, title: m.title,
          lessons: m.lessons.map((l) => ({ id: l.id, title: l.title, duration: l.duration, isFree: l.isFree })),
          materials: m.materials.map((x) => ({ id: x.id, title: x.title, fileType: x.fileType })),
        })),
      };
    }
    detailCache.set(id, { at: Date.now(), course });
    return course;
  } catch {
    return hit?.course ?? null;
  }
}
