"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { apiCached } from "../api";
import { useMy } from "../MyContext";
import { subjectLogo, subjectTheme } from "../ui";
import VerifyBanner from "@/components/my/VerifyBanner";

/**
 * Student dashboard — bright, professional layout (white cards with soft
 * shadows on a light page, like Coursera / Khan Academy) with the original
 * welcome banner (student + rocket) and gentle kid-friendly motion:
 * cards slide in one after another, numbers count up, progress bars fill.
 * Same data as before.
 */
type Enrolled = { id: string; title: string; totalLessons: number; completedLessons: number; progressPercent: number; remainingDurationSeconds: number };
type LastWatched = { courseId: string; courseTitle: string; moduleTitle: string; lessonId: string; lessonTitle: string } | null;
type Xp = { level: number; title: string; xp?: number; floor?: number; toNext?: number; progressPct?: number; xpPerLevel?: number; rewards?: { video?: number; quizCorrect?: number; quizFinished?: number; exercise?: number; weekly?: number } };
type Weekly = { completed?: boolean; reward?: number; xp?: number; coinsEarned?: number; medal?: { icon: string; label: string } | null; exercise: { title: string } | null };
/** Badge type → emoji (same map as the mobile app). */
const BADGE_EMOJI: Record<string, string> = {
  "super-master": "🥇", master: "🥈", pro: "🥉",
  "coding-gold": "🥇", "coding-silver": "🥈", "coding-bronze": "🥉",
  "weekly-champion": "🏆", "weekly-finalist": "🎖️", "weekly-solver": "✅",
};
type Course = { id: string; title: string; subtitle?: string | null; rating?: number; students?: number | string; enrolledStudents?: number; lessonCount?: number; totalDurationSeconds?: number };

const fmtLeft = (s: number) => { if (!s || s <= 0) return "—"; const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h ${m}m remaining` : `${Math.max(1, m)}m remaining`; };
const fmtDur = (s?: number) => {
  if (!s || s <= 0) return "0 Mins";
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = Math.floor(s % 60);
  return h ? `${h} Hours ${m} Mins` : `${m} Mins ${sec} Sec`;
};
const progressLabel = (p: number) => (p <= 0 ? "🚀 Ready to start!" : p < 25 ? `⚡ Just started · ${p}%` : p < 50 ? `🔥 Making progress · ${p}%` : p < 75 ? `💪 Halfway there · ${p}%` : p < 100 ? `🌟 Almost done · ${p}%` : "🏆 Completed · 100%");
const level = (p: number) => (p >= 70 ? { t: "Advanced", c: "#C2410C", b: "#FFEDD5", d: "●" } : p >= 30 ? { t: "Intermediate", c: "#A16207", b: "#FEF9C3", d: "●" } : { t: "Beginner", c: "#15803D", b: "#DCFCE7", d: "●" });

/** Counts up from 0 to `to` once (respects reduced motion). */
function useCountUp(to: number, ms = 900) {
  const [v, setV] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { setV(to); return; }
    const start = performance.now(), a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - Math.pow(1 - k, 3);
      setV(Math.round(a + (to - a) * eased));
      if (k < 1) raf = requestAnimationFrame(tick); else from.current = to;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

export default function MyDashboard() {
  const { user } = useMy();
  const [enrolled, setEnrolled] = useState<Enrolled[] | null>(null);
  const [completedVideos, setCompletedVideos] = useState(0);
  const [lastWatched, setLastWatched] = useState<LastWatched>(null);
  const [achCount, setAchCount] = useState(0);
  const [latestAch, setLatestAch] = useState<{ title: string; badgeType?: string } | null>(null);
  const [xp, setXp] = useState<Xp | null>(null);
  const [xpHowOpen, setXpHowOpen] = useState(false);
  const [weekly, setWeekly] = useState<Weekly | null>(null);
  const [courses, setCourses] = useState<Course[] | null>(null);
  const [local, setLocal] = useState<{ courseId?: string; lessonId?: string } | null>(null);

  useEffect(() => {
    try { setLocal(JSON.parse(localStorage.getItem("ck_last_lesson") || "null")); } catch { /* ignore */ }
    apiCached("/api/student/dashboard", async (d) => {
      const list: Enrolled[] = d.enrolledCourses || [];
      setEnrolled(list); setCompletedVideos(d.completedVideos || 0); setLastWatched(d.lastWatched || null);
    }).catch(() => setEnrolled([]));
    // Same list as the mobile app (quiz + coding + weekly medals); newest first.
    apiCached("/api/achievements?include=coding", (d) => {
      const list: { title: string; badgeType?: string; earnedAt?: string; createdAt?: string }[] = d.achievements || [];
      setAchCount(list.length);
      const t = (a: (typeof list)[number]) => new Date(a.earnedAt || a.createdAt || 0).getTime();
      setLatestAch(list.length ? [...list].sort((a, b) => t(b) - t(a))[0] : null);
    }).catch(() => {});
    apiCached("/api/xp", (d) => { if (d?.xp) setXp(d.xp); }).catch(() => {});
    apiCached("/api/weekly-coding", (d) => setWeekly(d)).catch(() => setWeekly({ exercise: null }));
    apiCached("/api/courses", (d) => setCourses(d.courses || [])).catch(() => setCourses([]));
  }, []);

  // Continue Learning target: last opened lesson (this browser) → last completed lesson (server) → first course.
  const cont = useMemo(() => {
    if (!enrolled?.length) return null;
    const byId = (id?: string) => enrolled.find((c) => c.id === id);
    const course = byId(local?.courseId) || byId(lastWatched?.courseId) || enrolled[0];
    const lessonId = local?.courseId === course.id ? local?.lessonId : lastWatched?.courseId === course.id ? lastWatched?.lessonId : undefined;
    const sub = lastWatched?.courseId === course.id ? `${lastWatched.moduleTitle} · ${lastWatched.lessonTitle}` : `${course.completedLessons} of ${course.totalLessons} lessons completed`;
    return { course, href: lessonId ? `/my/lesson/${lessonId}?course=${course.id}` : `/my/courses/${course.id}`, sub };
  }, [enrolled, local, lastWatched]);

  const recommended = useMemo(() => {
    const list = courses || [];
    const pick: Course[] = [];
    const isC = (t: string) => t === "c" || t.includes("c programming") || t.startsWith("c ");
    [(t: string) => t.includes("python"), (t: string) => t.includes("java") && !t.includes("javascript"), isC].forEach((fn) => {
      const m = list.find((c) => fn((c.title || "").toLowerCase().trim()));
      if (m && !pick.includes(m)) pick.push(m);
    });
    list.forEach((c) => { if (pick.length < 3 && !pick.includes(c)) pick.push(c); });
    return pick.slice(0, 3);
  }, [courses]);

  const first = (user?.name || "Learner").split(" ")[0];
  const enrolledIds = new Set((enrolled || []).map((c) => c.id));
  const resumeHref = cont?.href || "/my/courses";

  return (
    <div className="pro mx-auto w-full max-w-[1400px] space-y-7 pt-2 text-[#1E1B4B]">
      <style>{CSS}</style>
      <VerifyBanner light />

      {/* ── Welcome banner (the original one: student + rocket + floating code chips) ── */}
      <section className="pro-in pro-aurora relative min-h-[180px] overflow-hidden rounded-[24px] p-5 text-white md:min-h-[200px] md:p-6"
        style={{ background: "radial-gradient(circle at 65% 50%, rgba(124,47,255,0.35) 0%, rgba(91,32,180,0.15) 25%, transparent 50%), radial-gradient(circle at 78% 30%, rgba(236,72,153,0.18) 0%, transparent 32%), linear-gradient(100deg, #1E0B4B 0%, #2A1065 35%, #3B1383 60%, #24104F 100%)", boxShadow: "0 20px 40px -18px rgba(76,29,149,0.55)" }}>
        <div className="pointer-events-none absolute -left-[5%] top-[30%] h-[300px] w-[250px] blur-[30px]" style={{ background: "radial-gradient(ellipse,rgba(251,191,36,0.16),transparent 70%)" }} />
        <div className="pointer-events-none absolute bottom-[-15%] right-0 h-[250px] w-[300px] blur-[28px]" style={{ background: "radial-gradient(ellipse,rgba(249,115,22,0.18),rgba(251,191,36,0.08),transparent 65%)" }} />
        {[["12%", "55%", "#fff"], ["25%", "70%", "#fbbf24"], ["8%", "80%", "#f472b6"], ["70%", "60%", "#fff"], ["50%", "48%", "#f472b6"], ["82%", "40%", "#fbbf24"]].map(([t, l, c], i) => (
          <span key={i} className="pro-spark pointer-events-none absolute h-[3px] w-[3px] rounded-full" style={{ top: t, left: l, background: c, boxShadow: `0 0 6px ${c}`, animationDelay: `${i * 0.6}s` }} />
        ))}

        <div className="relative z-[2] max-w-full md:max-w-[55%]">
          <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/10 py-1 pl-3 pr-1.5 text-[0.8rem] font-bold text-white/90 backdrop-blur">
            <span><span className="text-amber-300">★</span> Level {xp?.level ?? 1} · {xp?.title ?? "Beginner"}</span>
            {/* Progress to the next level */}
            <span className="flex items-center gap-2 rounded-full bg-black/20 px-2.5 py-1" title={`${xp?.progressPct ?? 0}% to Level ${(xp?.level ?? 1) + 1}`}>
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-white/15">
                <span className="pro-fill block h-full rounded-full bg-gradient-to-r from-amber-300 to-pink-400" style={{ width: `${Math.max(4, Math.min(100, xp?.progressPct ?? 0))}%` }} />
              </span>
              <span className="text-[11px] text-white/70">Lv {(xp?.level ?? 1) + 1}</span>
            </span>
          </div>
          <h1 className="mt-2 text-[clamp(1.5rem,2.6vw,2.05rem)] font-extrabold leading-tight tracking-tight">
            Hey <span className="bg-gradient-to-r from-amber-200 via-pink-300 to-fuchsia-300 bg-clip-text text-transparent">{first}!</span> <span className="pro-wave inline-block">👋</span>
          </h1>
          <p className="mb-4 mt-0.5 text-[0.95rem] font-medium text-white/80">Ready for today&apos;s coding adventure?</p>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={resumeHref} className="pro-glow inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-[#FFD84D] to-[#FFB020] px-6 py-2.5 text-[0.9rem] font-extrabold text-[#3B0764] shadow-[0_8px_22px_rgba(255,184,32,0.35)] transition hover:-translate-y-0.5 hover:shadow-[0_12px_28px_rgba(255,184,32,0.5)]">
              <Play size={16} fill="currentColor" /> {cont ? "Continue Learning" : "Start Learning"}
            </Link>
            <span className="pro-float text-sm font-semibold italic text-[#E9D5FF]">↗ Try this week’s challenge!</span>
          </div>
        </div>

        {/* Illustration */}
        <div className="pointer-events-none absolute right-0 top-0 hidden h-full w-[48%] md:block">
          <img src="/desk/rocket.png" alt="" className="pro-rocket absolute right-[3%] top-[7%] w-[30%] max-w-[150px] -rotate-[25deg]" style={{ mixBlendMode: "screen", filter: "drop-shadow(0 0 8px rgba(216,180,254,0.5)) drop-shadow(0 0 16px rgba(124,47,255,0.25))" }} />
          <div className="pro-f3 absolute right-[2px] top-[46%] z-[3] flex h-[38px] w-[42px] items-center justify-center rounded-[10px] border border-pink-400/30 bg-white/10 backdrop-blur"><span className="font-mono text-xs font-extrabold text-fuchsia-200">JS</span></div>
          <div className="pro-f2 absolute bottom-[10%] right-[6%] z-[3] flex h-[38px] w-[42px] items-center justify-center rounded-[10px] border border-indigo-400/30 bg-white/10 backdrop-blur"><span className="font-mono text-xs font-extrabold text-indigo-200">Py</span></div>

          {/* Code bubble that "types" a line for the student */}
          <div className="pro-f1 absolute left-[2%] top-[6%] z-[3] rounded-xl border border-white/15 bg-[#0F0A2E]/70 px-3 py-2 font-mono text-[11.5px] shadow-lg backdrop-blur lg:left-[4%]">
            <div className="mb-1 flex gap-1"><i className="h-1.5 w-1.5 rounded-full bg-[#F87171]" /><i className="h-1.5 w-1.5 rounded-full bg-[#FBBF24]" /><i className="h-1.5 w-1.5 rounded-full bg-[#34D399]" /></div>
            <span className="text-[#C084FC]">print</span><span className="text-white/70">(</span>
            <span className="pro-type inline-block max-w-0 overflow-hidden whitespace-nowrap align-bottom text-[#86EFAC]" style={{ ["--w" as string]: `${Math.min(18, first.length + 6)}ch` }}>&quot;Hi {first}!&quot;</span>
            <span className="text-white/70">)</span><span className="pro-caret ml-0.5 inline-block h-3 w-[2px] translate-y-[2px] bg-white/80" />
          </div>

          {/* The student. The box keeps the picture's shape (1536×1024) so the
              "CodingKida" logo can sit exactly on the laptop lid, and it is short
              enough that the hair is never cut off at the top. */}
          <div className="absolute bottom-[-6px] right-[40px] z-[2] aspect-[3/2] h-[175px] lg:right-[96px] lg:h-[205px]">
            <img src="/desk/student.png" alt="Student coding on a laptop" className="h-full w-full object-contain" style={{ filter: "drop-shadow(0 12px 28px rgba(0,0,0,0.45)) drop-shadow(0 0 20px rgba(124,47,255,0.12))" }} />
            {/* Logo on the back of the laptop lid (lid is see-through in the picture) */}
            <span className="pro-lid absolute left-[34.2%] top-[66%] flex select-none flex-col items-center leading-none text-white"
              style={{ transform: "translate(-50%,-50%) skewX(19deg) rotate(1.5deg)" }}>
              <span className="text-[10px] font-black text-[#FDE68A] lg:text-[11px]">&lt;/&gt;</span>
              <span className="mt-0.5 text-[9px] font-black tracking-wide lg:text-[10px]">Coding<span className="text-[#FDE68A]">Kida</span></span>
            </span>
          </div>
        </div>
      </section>

      {/* ── Level & XP (same card as the mobile app). XP = learning points; every 100 XP = 1 level. ── */}
      {(() => {
        const lv = xp?.level ?? 1, total = xp?.xp ?? 0, per = xp?.xpPerLevel ?? 100;
        const into = Math.max(0, total - (xp?.floor ?? 0)), pct = Math.max(4, Math.min(100, xp?.progressPct ?? 0));
        const r = xp?.rewards || {};
        return (
          <section className="pro-in relative overflow-hidden rounded-[20px] border-[1.5px] border-[#DDD6F7] bg-[#F3F1FB] px-4 py-3 shadow-[0_6px_18px_-10px_rgba(101,56,255,0.25)]" style={{ animationDelay: "0.03s" }}>
            <span aria-hidden className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-[rgba(101,56,255,0.07)]" />
            <div className="relative flex flex-wrap items-center gap-x-4 gap-y-2">
              <span className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-full border-[2.5px] border-[#FFC400] bg-[#7A3BFF] text-white">
                <span className="text-[17px] font-black leading-none">{lv}</span>
                <span className="text-[6.5px] font-black tracking-[0.6px]">LEVEL</span>
              </span>
              <div className="min-w-[110px]">
                <div className="truncate text-[15px] font-black leading-tight text-[#5B2EF0]">{xp?.title ?? "Starter"}</div>
                <div className="text-[12px] font-bold text-[#5C6680]">⭐ {total} XP earned</div>
              </div>
              <div className="min-w-[200px] flex-1">
                <div className="h-2.5 overflow-hidden rounded-lg bg-[#E2DCF7]">
                  <div className="pro-fill h-full rounded-lg bg-[#7A3BFF]" style={{ width: `${pct}%` }} />
                </div>
                <div className="mt-1 text-[11.5px] font-bold text-[#5C6680]">
                  {into} / {per} XP · {xp?.toNext ?? per} more XP to reach Level {lv + 1} 🚀
                </div>
              </div>
              <button onClick={() => setXpHowOpen((v) => !v)} aria-expanded={xpHowOpen}
                className="flex shrink-0 items-center gap-2 rounded-xl border border-[#E8E4F6] bg-white px-3 py-1.5 transition hover:bg-[#FAF9FF]">
                <span className="text-[12.5px] font-extrabold text-[#5B2EF0]">How to earn XP</span>
                <span className="text-[10px] font-extrabold text-[#5C6680]">{xpHowOpen ? "▲" : "▼"}</span>
              </button>
            </div>
            {xpHowOpen && (
              <div className="relative mt-2.5 flex flex-wrap gap-1.5">
                {[`🎬 Watch a video +${r.video ?? 10}`, `✅ Right quiz answer +${r.quizCorrect ?? 5}`, `🧠 Finish a quiz +${r.quizFinished ?? 20}`, `💻 Solve an exercise +${r.exercise ?? 30}`, `🔥 Weekly challenge +${r.weekly ?? 50}`].map((t) => (
                  <span key={t} className="rounded-xl border border-[#E8E4F6] bg-white px-2.5 py-1 text-[12px] font-extrabold text-[#4B3FA0]">{t}</span>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* ── Stat cards ── */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard i={1} color="#7C3AED" tint="#F3EEFF" icon="/desk/icon-books.png" value={enrolled?.length ?? 0} label="Enrolled Courses"
          sub={enrolled?.length ? `${enrolled.length} course${enrolled.length > 1 ? "s" : ""} enrolled` : "No courses yet"} cta="Start learning" href="/my/enrolled" />
        <StatCard i={2} color="#16A34A" tint="#EAFBF0" icon="/desk/icon-check.png" value={completedVideos} label="Videos Completed" sub="Lessons completed" cta="Continue watching" href="/my/completed" />
        <StatCard i={3} color="#D97706" tint="#FFF6E0" icon="/desk/icon-trophy.png" emoji={latestAch ? (BADGE_EMOJI[latestAch.badgeType || ""] || "🏅") : "🏆"}
          value={achCount} label="My Achievements" sub={latestAch ? `Latest: ${latestAch.title}` : "Earn your first badge!"} cta="See achievements" href="/my/achievements" />
        {/* Weekly Challenge (this week's coding program, same as mobile) — replaces the old Weekly Streak tile */}
        <StatCard i={4} color="#16A34A" tint="#E9F9EF" icon="/desk/icon-flame.png" emoji={weekly?.completed ? (weekly.medal?.icon || "✅") : "🔥"}
          value={weekly?.completed ? 1 : 0} suffix=" / 1" label="Weekly Challenge" href="/my/weekly"
          cta={weekly?.completed ? "See this week’s solvers" : "Start coding"}
          sub={!weekly ? "Loading…" : !weekly.exercise ? "New challenge every Monday" : weekly.completed ? `${weekly.medal?.label || "Solved"} · +${weekly.coinsEarned ?? 0} coins` : weekly.exercise.title} />
      </section>

      {/* ── Continue Learning + Weekly Challenge ── */}
      <section className="flex flex-col gap-5 lg:flex-row lg:items-stretch">
        <div className="pro-in flex min-w-0 flex-1 flex-col" style={{ animationDelay: "0.25s" }}>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-[1.15rem] font-extrabold">Continue Learning</h2>
            <span className="rounded-full bg-[#FFF6E0] px-3 py-1 text-xs font-bold text-[#B45309]">⭐ Earn +20 XP</span>
          </div>
          {cont ? (() => {
            const c = cont.course, lv = level(c.progressPercent), th = subjectTheme(c.title), logo = subjectLogo(c.title);
            return (
              <div className="pro-card group flex flex-1 flex-col gap-5 p-5 sm:flex-row sm:items-center md:p-6">
                <Link href={cont.href} className="relative flex h-[88px] w-[88px] shrink-0 items-center justify-center overflow-hidden rounded-2xl shadow-md transition duration-300 group-hover:scale-105" style={{ background: th.gradient }}>
                  {logo ? <img src={logo} alt="" className="h-12 w-12 object-contain drop-shadow" /> : <span className="text-4xl">📘</span>}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/0 transition group-hover:bg-black/25">
                    <span className="flex h-9 w-9 scale-75 items-center justify-center rounded-full bg-white text-[#7C3AED] opacity-0 shadow transition group-hover:scale-100 group-hover:opacity-100"><Play size={15} fill="currentColor" /></span>
                  </span>
                </Link>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-lg font-extrabold">{c.title}</h3>
                    <span className="rounded-full px-2.5 py-0.5 text-[11px] font-bold" style={{ color: lv.c, background: lv.b }}>{lv.d} {lv.t}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[#6B7280]">{cont.sub}</p>
                  <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#EEF0F4]">
                    <div className="pro-fill h-full rounded-full bg-gradient-to-r from-[#7C3AED] via-[#A855F7] to-[#EC4899]" style={{ width: `${Math.max(3, c.progressPercent)}%` }} />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[13px]">
                    <span className="font-bold text-[#6D28D9]">{progressLabel(c.progressPercent)}</span>
                    <span className="text-[#9CA3AF]">⏱ {fmtLeft(c.remainingDurationSeconds)}</span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[12.5px]">
                    <span className="font-medium text-[#6B7280]">{c.completedLessons} of {c.totalLessons} lessons completed</span>
                    <span className="font-semibold text-[#B45309]">🏅 Finish to unlock badge</span>
                  </div>
                </div>
                <Link href={cont.href}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#7C3AED] px-6 py-3 text-sm font-bold text-white shadow-[0_6px_16px_rgba(124,58,237,0.3)] transition hover:-translate-y-0.5 hover:bg-[#6D28D9]">
                  Resume Lesson <Play size={13} fill="#fff" />
                </Link>
              </div>
            );
          })() : (
            <div className="pro-card flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <div className="pro-bob text-5xl">🚀</div>
              <div className="text-lg font-extrabold">{enrolled === null ? "Loading your progress…" : "Start your coding journey!"}</div>
              {enrolled !== null && <p className="max-w-sm text-sm text-[#6B7280]">Watch the free lessons first, then unlock a full course when you are ready.</p>}
              {enrolled !== null && (
                <Link href="/my/courses" className="rounded-xl bg-[#7C3AED] px-6 py-3 text-sm font-bold text-white shadow-[0_6px_16px_rgba(124,58,237,0.3)] transition hover:-translate-y-0.5">Explore courses →</Link>
              )}
            </div>
          )}
        </div>

      </section>

      {/* ── Recommended for You ── */}
      <section className="pro-in" style={{ animationDelay: "0.45s" }}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[1.15rem] font-extrabold">Recommended for You</h2>
          <Link href="/my/courses" className="text-sm font-bold text-[#7C3AED] hover:underline">View all →</Link>
        </div>
        {courses === null ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => <div key={i} className="pro-skel h-[330px] rounded-[22px]" />)}
          </div>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {recommended.map((c, i) => <CourseCard key={c.id} c={c} i={i} enrolled={enrolledIds.has(c.id)} />)}
          </div>
        )}
      </section>
    </div>
  );
}

function StatCard({ i, color, tint, icon, emoji, value, suffix, label, sub, cta, href, pips }: { i: number; color: string; tint: string; icon: string; emoji?: string; value: number; suffix?: string; label: string; sub: string; cta: string; href: string; pips?: number }) {
  const shown = useCountUp(value);
  return (
    <Link href={href} className="pro-card pro-in group relative flex flex-col justify-between gap-3 overflow-hidden p-5" style={{ animationDelay: `${0.05 + i * 0.07}s` }}>
      <span className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full opacity-60 transition duration-500 group-hover:scale-125" style={{ background: tint }} />
      <div className="relative flex items-center justify-between">
        <span className="flex h-12 w-12 items-center justify-center rounded-xl transition duration-300 group-hover:-rotate-6 group-hover:scale-110" style={{ background: tint }}>
          {emoji ? <span className="text-[28px] leading-none">{emoji}</span> : <img src={icon} alt="" className="h-8 w-8 object-contain" />}
        </span>
        <span className="text-[2.1rem] font-extrabold leading-none tracking-tight">{shown}{suffix && <span className="text-lg font-bold text-[#9CA3AF]">{suffix}</span>}</span>
      </div>
      <div className="relative">
        <div className="text-[15px] font-bold">{label}</div>
        {pips !== undefined && (
          <div className="mt-1.5 flex gap-1.5">
            {Array.from({ length: 7 }, (_, k) => (
              <span key={k} className="h-2 w-2 rounded-full transition" style={{ background: k < Math.min(pips, 7) ? color : "#F1E4E8" }} />
            ))}
          </div>
        )}
        <div className="mt-0.5 truncate text-[13px] text-[#6B7280]" title={sub}>{sub}</div>
      </div>
      <span className="relative inline-flex items-center gap-1 text-[13px] font-bold" style={{ color }}>
        {cta} <ArrowRight size={12} className="transition group-hover:translate-x-1" />
      </span>
    </Link>
  );
}

function CourseCard({ c, enrolled, i }: { c: Course; enrolled: boolean; i: number }) {
  const th = subjectTheme(c.title);
  const rating = Number(c.rating) || 0;
  const chips = [`📖 ${c.lessonCount ?? 0} Lessons`, `🕐 ${fmtDur(c.totalDurationSeconds)}`, `🎓 ${c.enrolledStudents ?? (Number(c.students) || 0)} Students`];
  return (
    <div className="pro-card pro-in group flex flex-col overflow-hidden" style={{ animationDelay: `${0.5 + i * 0.08}s` }}>
      <Link href={`/my/courses/${c.id}`} className="relative flex aspect-video items-center justify-center overflow-hidden" style={{ background: th.gradient }}>
        {th.banner ? <img src={th.banner} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-110" draggable={false} /> : <span className="text-6xl">📘</span>}
        <span className="absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent" />
        {enrolled && <span className="absolute left-3 top-3 rounded-full bg-[#22C55E] px-3 py-1 text-[11px] font-bold text-white shadow">✓ Enrolled</span>}
        <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-white text-[#7C3AED] opacity-0 shadow-lg transition duration-300 group-hover:translate-y-0 group-hover:opacity-100"><Play size={16} fill="currentColor" /></span>
      </Link>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-[1.05rem] font-extrabold uppercase leading-snug">{c.title}</h3>
        <p className="mt-1 line-clamp-2 min-h-[40px] text-sm text-[#6B7280]">{c.subtitle || `Learn ${c.title} programming from basics to advanced concepts`}</p>
        <div className="mt-3 flex items-center gap-1.5 text-sm font-bold text-[#F59E0B]">
          ★ {rating ? rating.toFixed(1).replace(/\.0$/, "") : "New"}
          <span className="tracking-wider">{[1, 2, 3, 4, 5].map((k) => (k <= Math.round(rating) ? "★" : "☆")).join("")}</span>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {chips.map((t) => <span key={t} className="rounded-lg bg-[#F5F3FF] px-2.5 py-1 text-xs font-semibold text-[#5B21B6]">{t}</span>)}
        </div>
        <div className="flex-1" />
        <div className="mt-4 flex items-center gap-2">
          <Link href={`/my/courses/${c.id}`}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold text-white transition hover:-translate-y-0.5 hover:brightness-110"
            style={{ background: th.accent, boxShadow: `0 8px 18px -6px ${th.accent}88` }}>
            {enrolled ? "Continue" : "Start Learning"} <ArrowRight size={14} />
          </Link>
          <span className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-3 py-2.5 text-xs font-bold text-[#B45309]">👑 Pro</span>
        </div>
      </div>
    </div>
  );
}

const CSS = `
.pro .pro-card{background:#fff;border:1px solid #ECEAF5;border-radius:22px;box-shadow:0 1px 2px rgba(16,24,40,.04),0 8px 24px -6px rgba(76,29,149,.10);transition:transform .3s cubic-bezier(.2,.8,.2,1),box-shadow .3s}
.pro .pro-card:hover{transform:translateY(-4px);box-shadow:0 2px 4px rgba(16,24,40,.05),0 18px 36px -10px rgba(76,29,149,.20)}
@keyframes proIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes proFill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes proF1{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-10px) rotate(3deg)}}
@keyframes proF2{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-7px) rotate(-3deg)}}
@keyframes proF3{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-5px) scale(1.04)}}
@keyframes proRocket{0%,100%{transform:rotate(-25deg) translateY(0)}50%{transform:rotate(-22deg) translateY(-8px)}}
@keyframes proSpark{0%,100%{opacity:.2;transform:scale(.8)}50%{opacity:.9;transform:scale(1.2)}}
@keyframes proWave{0%,60%,100%{transform:rotate(0)}10%,30%{transform:rotate(14deg)}20%{transform:rotate(-8deg)}40%{transform:rotate(-4deg)}50%{transform:rotate(10deg)}}
@keyframes proFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-3px)}}
@keyframes proBob{0%,100%{transform:translateY(0) rotate(0)}50%{transform:translateY(-6px) rotate(-4deg)}}
@keyframes proGlow{0%,100%{box-shadow:0 8px 22px rgba(255,184,32,.35)}50%{box-shadow:0 8px 30px rgba(255,184,32,.6)}}
@keyframes proSkel{0%{background-position:-400px 0}100%{background-position:400px 0}}
.pro .pro-in{animation:proIn .55s cubic-bezier(.2,.8,.2,1) backwards}
.pro .pro-fill{transform-origin:left;animation:proFill 1.1s cubic-bezier(.2,.8,.2,1) .4s both}
.pro .pro-f1{animation:proF1 5s ease-in-out infinite}
.pro .pro-f2{animation:proF2 4.5s ease-in-out infinite;animation-delay:1.2s}
.pro .pro-f3{animation:proF3 6s ease-in-out infinite}
.pro .pro-rocket{animation:proRocket 4s ease-in-out infinite}
.pro .pro-spark{animation:proSpark 3.5s ease-in-out infinite}
.pro .pro-wave{animation:proWave 2.5s ease-in-out infinite;transform-origin:70% 70%}
.pro .pro-float{animation:proFloat 3.5s ease-in-out infinite}
.pro .pro-bob{animation:proBob 3.5s ease-in-out infinite}
.pro .pro-glow{animation:proGlow 2.6s ease-in-out infinite}
.pro .pro-skel{background:linear-gradient(90deg,#F3F1FA 25%,#FBFAFF 50%,#F3F1FA 75%);background-size:800px 100%;animation:proSkel 1.4s linear infinite}
/* Slowly turning colour light behind the welcome banner */
@keyframes proSpin{to{transform:rotate(360deg)}}
.pro .pro-aurora::before{content:"";position:absolute;inset:-60%;pointer-events:none;background:conic-gradient(from 0deg,transparent 0deg,rgba(236,72,153,.16) 60deg,transparent 120deg,rgba(124,58,237,.22) 200deg,transparent 260deg,rgba(251,191,36,.10) 320deg,transparent 360deg);animation:proSpin 22s linear infinite}
/* Code bubble: types "Hi <name>!", pauses, erases, repeats */
@keyframes proType{0%,8%{max-width:0}45%,85%{max-width:var(--w)}100%{max-width:0}}
@keyframes proCaret{0%,49%{opacity:1}50%,100%{opacity:0}}
.pro .pro-type{animation:proType 5s steps(12,end) infinite}
.pro .pro-caret{animation:proCaret 1s step-end infinite}
/* Logo on the laptop lid glows softly, like a real laptop logo */
@keyframes proLid{0%,100%{opacity:.75;text-shadow:0 0 4px rgba(253,230,138,.5)}50%{opacity:1;text-shadow:0 0 10px rgba(253,230,138,.9),0 0 18px rgba(192,132,252,.6)}}
.pro .pro-lid{animation:proLid 3s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.pro *,.pro .pro-aurora::before{animation:none!important;transition:none!important}.pro .pro-type{max-width:none}}
`;
