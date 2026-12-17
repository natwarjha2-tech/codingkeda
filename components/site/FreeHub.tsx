"use client";
/* eslint-disable @next/next/no-img-element */
import { useMemo } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { subjectLogo, subjectTheme } from "@/app/my/ui";
import PlayArea from "@/components/home/PlayArea";
import type { FreeLesson, FreeCodingProblem } from "@/app/services/free-learning.service";

export interface HubTutorial {
  id: string; name: string; emoji: string; tagline: string;
  color: { bg: string; edge: string; ink: string; btn: string };
  topics: { slug: string; title: string; emoji: string; summary: string }[];
}

type TabKey = "videos" | "coding" | "tutorials" | "puzzles" | "playground" | "weekly";

/** What Codo (the floating guide) says when it points at each tab. */
const TAB_TIPS: Record<TabKey, string> = {
  videos: "Free video lessons from real courses! 🎬 Tap here.",
  coding: "Solve real coding questions and earn coins! 💻 Tap here.",
  tutorials: "Short, easy lessons in Python, Java and C 📖 Tap here.",
  puzzles: "Fun 30-second coding puzzles! 🎮 Tap here.",
  playground: "Write and run your own code! 🧪 Tap here.",
  weekly: "A new challenge every Monday. Be the first to solve it! 🔥 Tap here.",
};

const DIFF: Record<string, string> = {
  easy: "bg-[#DCFCE7] text-[#15803D]",
  medium: "bg-[#FEF3C7] text-[#B45309]",
  hard: "bg-[#FEE2E2] text-[#B91C1C]",
};

/** "1356" / "22:36" / "1:02:03" → "22 min". */
function fmtDur(d: string): string {
  const s = String(d || "").trim();
  if (!s) return "";
  let secs = 0;
  if (!s.includes(":")) secs = parseInt(s, 10) || 0;
  else {
    const p = s.split(":").map((x) => parseInt(x, 10) || 0);
    secs = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + (p[1] || 0);
  }
  if (secs <= 0) return "";
  const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
  return h ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
}

const key = (t: string) => (t || "").trim().toLowerCase();
const nice = (t: string) => (t.length <= 3 ? t.toUpperCase() : t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());

/**
 * Student page (/free-learning): everything free in one place, organised in
 * tabs (like Khan Academy / Codecademy): Videos · Coding questions · Tutorials
 * · Puzzles · Playground · Weekly challenge, with a subject filter
 * (All / C / Java / Python …). Tab and subject live in the URL so links and
 * the back button work.
 */
export default function FreeHub({ lessons, problems, tutorials, weeklyTitle }: {
  lessons: FreeLesson[]; problems: FreeCodingProblem[]; tutorials: HubTutorial[]; weeklyTitle: string | null;
}) {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  // ?course=<id> (from a course card "Try free") → that course's subject, on Videos.
  const fromCourse = params.get("course");
  const courseSubject = fromCourse ? lessons.find((l) => l.courseId === fromCourse)?.courseTitle || problems.find((p) => p.courseId === fromCourse)?.courseTitle : undefined;

  const tab = ((params.get("tab") as TabKey) || "videos");
  const subject = key(params.get("subject") || courseSubject || "all");

  const setParam = (next: { tab?: TabKey; subject?: string }) => {
    const q = new URLSearchParams(params.toString());
    q.delete("course");
    if (next.tab) q.set("tab", next.tab);
    if (next.subject !== undefined) { if (next.subject === "all") q.delete("subject"); else q.set("subject", next.subject); }
    router.replace(`${pathname}?${q.toString()}`, { scroll: false });
  };

  // Subjects from courses (videos + questions) and tutorials, de-duplicated.
  const subjects = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of tutorials) m.set(key(t.name), t.name);
    for (const l of lessons) if (!m.has(key(l.courseTitle))) m.set(key(l.courseTitle), nice(l.courseTitle));
    for (const p of problems) if (!m.has(key(p.courseTitle))) m.set(key(p.courseTitle), nice(p.courseTitle));
    return Array.from(m.entries()).map(([k, label]) => ({ k, label }));
  }, [lessons, problems, tutorials]);

  const match = (title: string) => subject === "all" || key(title) === subject;
  const vids = lessons.filter((l) => match(l.courseTitle));
  const qs = problems.filter((p) => match(p.courseTitle));
  const tuts = tutorials.filter((t) => match(t.name));
  const tutCount = tutorials.reduce((s, t) => s + t.topics.length, 0);

  const TABS: { k: TabKey; e: string; label: string; n?: number; subj: boolean }[] = [
    { k: "videos", e: "🎬", label: "Free videos", n: lessons.length, subj: true },
    { k: "coding", e: "💻", label: "Coding questions", n: problems.length, subj: true },
    { k: "tutorials", e: "📖", label: "Tutorials", n: tutCount, subj: true },
    { k: "puzzles", e: "🎮", label: "Puzzles", subj: false },
    { k: "playground", e: "🧪", label: "Code playground", subj: false },
    { k: "weekly", e: "🔥", label: "Weekly challenge", subj: false },
  ];
  const active = TABS.find((t) => t.k === tab) || TABS[0];

  return (
    <section className="px-5 pb-16">
      <div className="max-w-6xl mx-auto">
        {/* Tabs */}
        <div className="py-3">
          <div role="tablist" aria-label="Free learning" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
            {TABS.map((t) => {
              const on = t.k === active.k;
              return (
                <button key={t.k} role="tab" aria-selected={on} onClick={() => setParam({ tab: t.k })}
                  data-codo={on ? undefined : TAB_TIPS[t.k]}
                  className={`flex shrink-0 items-center gap-2 rounded-2xl border-2 px-4 py-2.5 text-[15px] font-black transition ${on
                    ? "border-[#7C3AED] bg-[#7C3AED] text-white shadow-[0_6px_16px_rgba(124,58,237,0.3)]"
                    : "border-[#EDE9FE] bg-white text-[#374151] hover:border-[#C4B5FD]"}`}>
                  <span>{t.e}</span>{t.label}
                  {t.n !== undefined && <span className={`rounded-full px-2 py-0.5 text-xs ${on ? "bg-white/25" : "bg-[#F3F0FF] text-[#6D28D9]"}`}>{t.n}</span>}
                </button>
              );
            })}
          </div>

          {/* Subject filter (only for tabs that have subjects) */}
          {active.subj && subjects.length > 1 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {[{ k: "all", label: "All subjects" }, ...subjects].map((s) => {
                const on = subject === s.k;
                const logo = s.k === "all" ? "" : subjectLogo(s.label);
                return (
                  <button key={s.k} onClick={() => setParam({ subject: s.k })}
                    className={`flex items-center gap-1.5 rounded-full border-2 px-3.5 py-1.5 text-sm font-bold transition ${on
                      ? "border-[#1E1B4B] bg-[#1E1B4B] text-white" : "border-[#E5E7EB] bg-white text-[#374151] hover:border-[#C4B5FD]"}`}>
                    {logo ? <img src={logo} alt="" className="h-4 w-4 object-contain" /> : s.k === "all" ? <span>✨</span> : null}
                    {s.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="mt-6">
          {/* ── Free videos ── */}
          {active.k === "videos" && (
            vids.length === 0 ? <Empty text="No free videos for this subject yet. Try another subject or the tutorials." /> : (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {vids.map((l) => {
                  const th = subjectTheme(l.courseTitle);
                  const dur = fmtDur(l.duration);
                  return (
                    <Link key={l.id} href={`/try/${l.id}?course=${encodeURIComponent(l.courseId)}`} prefetch={false}
                      data-codo={`Watch “${l.title}” for free! ▶ Tap the video.`}
                      className="group overflow-hidden rounded-[22px] border-2 border-[#EDE9FE] bg-white transition hover:-translate-y-1 hover:shadow-[0_14px_30px_-12px_rgba(76,29,149,0.25)]">
                      <div className="relative flex aspect-video items-center justify-center overflow-hidden" style={{ background: th.gradient }}>
                        {th.banner && <img src={th.banner} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                        <span className="absolute inset-0 bg-black/20" />
                        <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-xl text-[#7C3AED] shadow-lg transition group-hover:scale-110">▶</span>
                        <span className="absolute left-3 top-3 rounded-full bg-[#22C55E] px-2.5 py-0.5 text-[11px] font-black text-white">FREE</span>
                        {dur && <span className="absolute bottom-3 right-3 rounded-md bg-black/70 px-2 py-0.5 text-xs font-bold text-white">{dur}</span>}
                      </div>
                      <div className="p-4">
                        <div className="text-xs font-black uppercase tracking-wide" style={{ color: th.accent }}>{l.courseTitle}</div>
                        <h3 className="mt-1 line-clamp-2 font-black leading-snug">{l.title}</h3>
                        <p className="mt-1 truncate text-sm font-semibold text-[#6B7280]">{l.moduleTitle}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )
          )}

          {/* ── Coding questions ── */}
          {active.k === "coding" && (
            qs.length === 0 ? <Empty text="No free coding questions for this subject yet." /> : (
              <>
                <p className="mb-4 font-bold text-[#6B7280]">Solve real problems in our code editor. Run your code, submit it against test cases and earn coins. No sign-up needed.</p>
                <div className="overflow-hidden rounded-[22px] border-2 border-[#EDE9FE] bg-white">
                  {qs.map((p, i) => (
                    <Link key={p.id} prefetch={false}
                      href={`/try/${p.lessonId}?course=${encodeURIComponent(p.courseId)}&exercise=${encodeURIComponent(p.id)}`}
                      data-codo={`Can you solve “${p.title}”? 💻 Tap to open the code editor!`}
                      className={`flex items-center gap-4 px-5 py-4 transition hover:bg-[#F5F3FF] ${i ? "border-t border-[#F1EFF8]" : ""}`}>
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F3F0FF] text-sm font-black text-[#6D28D9]">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-black">{p.title}</span>
                        <span className="block truncate text-xs font-bold text-[#6B7280]">{p.courseTitle} · From: {p.lessonTitle}</span>
                      </span>
                      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black capitalize ${DIFF[p.difficulty] || DIFF.medium}`}>{p.difficulty}</span>
                      <span className="hidden shrink-0 rounded-xl bg-[#7C3AED] px-4 py-2 text-sm font-black text-white sm:inline">Solve →</span>
                    </Link>
                  ))}
                </div>
              </>
            )
          )}

          {/* ── Tutorials ── */}
          {active.k === "tutorials" && (
            tuts.length === 0 ? <Empty text="No tutorials for this subject yet." /> : (
              <>
                <p className="mb-5 text-center text-lg font-black text-[#1E1B4B]">👇 Pick a language and press <span className="text-[#15803D]">Start</span>. Every example runs in your browser and each lesson ends with a quick quiz.</p>
                <div className={`grid grid-cols-1 gap-6 ${tuts.length > 1 ? "lg:grid-cols-3" : "mx-auto max-w-xl"}`}>
                  {tuts.map((t, idx) => {
                    const first = `/learn/${t.id}/${t.topics[0]?.slug ?? ""}`;
                    return (
                      <div key={t.id} className={`${t.color.bg} ${t.color.edge} relative flex flex-col rounded-[28px] border-2 border-b-8 p-6 transition hover:-translate-y-1`}>
                        {idx === 0 && tuts.length > 1 && (
                          <span className="absolute -top-3 left-6 rounded-full bg-[#FFD84D] px-3 py-1 text-xs font-black text-[#7C2D12] shadow">👉 Best first language</span>
                        )}
                        <Link href={first} className="flex items-center gap-4">
                          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-4xl shadow-sm">
                            {subjectLogo(t.name) ? <img src={subjectLogo(t.name)} alt="" className="h-10 w-10 object-contain" /> : t.emoji}
                          </span>
                          <span>
                            <span className={`block text-2xl font-black ${t.color.ink}`}>{t.name}</span>
                            <span className="block text-sm font-bold text-[#6B7280]">{t.topics.length} lessons</span>
                          </span>
                        </Link>
                        <p className="mt-3 text-[#374151]">{t.tagline}</p>
                        <ol className="mt-5 space-y-2">
                          {t.topics.map((tp, i) => (
                            <li key={tp.slug}>
                              <Link href={`/learn/${t.id}/${tp.slug}`} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 font-bold transition-transform hover:translate-x-1">
                                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F3F4F6] text-xs font-black">{i + 1}</span>
                                <span>{tp.emoji}</span>
                                <span className="flex-1">{tp.title}</span>
                                <span className={t.color.ink}>›</span>
                              </Link>
                            </li>
                          ))}
                        </ol>
                        <div className="mt-auto pt-6">
                          <Link href={first} data-codo={`Start ${t.name} from lesson 1! ${t.emoji} Tap here.`} className={`${t.color.btn} hub-start flex items-center justify-center gap-2 rounded-2xl border-b-[5px] px-5 py-3.5 text-lg font-black text-white hover:brightness-110`}>
                            ▶ Start {t.name} <span className="hub-arrow inline-block">→</span>
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <style>{`
@keyframes hubPulse{0%,100%{box-shadow:0 0 0 0 rgba(255,255,255,0)}50%{box-shadow:0 0 0 6px rgba(124,58,237,.18)}}
@keyframes hubNudge{0%,100%{transform:translateX(0)}50%{transform:translateX(5px)}}
.hub-start{animation:hubPulse 2.4s ease-in-out infinite}
.hub-arrow{animation:hubNudge 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.hub-start,.hub-arrow{animation:none}}
`}</style>
              </>
            )
          )}

          {/* ── Puzzles ── */}
          {active.k === "puzzles" && <div className="overflow-hidden rounded-[28px]"><PlayArea /></div>}

          {/* ── Playground ── */}
          {active.k === "playground" && (
            <div className="grid grid-cols-1 items-center gap-6 rounded-[28px] border-2 border-[#EDE9FE] bg-white p-6 md:p-8 lg:grid-cols-2">
              <div>
                <h2 className="text-3xl font-black">Code playground 🧪</h2>
                <p className="mt-2 text-lg text-[#4B5563]">A real code editor, the same one CodingKida students use. Write Python, Java, C or JavaScript, press Run and see what happens.</p>
                <div className="mt-5 flex flex-wrap gap-3">
                  <Link href="/try/editor" target="_blank" rel="noopener" prefetch={false} data-codo="Open the real code editor and press Run! 🚀"
                    className="rounded-2xl border-b-[6px] border-[#5B21B6] bg-[#7C3AED] px-6 py-3.5 font-black text-white hover:brightness-110">🚀 Open the code editor</Link>
                  <Link href="/playground" className="rounded-2xl border-2 border-b-[6px] border-[#DDD6FE] bg-white px-6 py-3.5 font-black text-[#6D28D9]">More about the playground</Link>
                </div>
                <p className="mt-3 text-sm font-bold text-[#6B7280]">The editor opens in a new tab, so you can keep this page open.</p>
              </div>
              <div className="overflow-hidden rounded-[22px] border-4 border-white bg-[#1E1B4B] shadow-xl">
                <div className="flex items-center gap-2 bg-[#16133A] px-4 py-3">
                  <span className="h-3 w-3 rounded-full bg-[#EF4444]" /><span className="h-3 w-3 rounded-full bg-[#FFB020]" /><span className="h-3 w-3 rounded-full bg-[#22C55E]" />
                  <span className="ml-3 text-xs font-bold text-white/70">hello.py · Python</span>
                </div>
                <pre className="p-5 font-mono text-sm leading-6 text-white">{`name = "Coder"\nfor i in range(3):\n    print("Hi", name, "!", i + 1)`}</pre>
              </div>
            </div>
          )}

          {/* ── Weekly challenge ── */}
          {active.k === "weekly" && (
            <div className="flex flex-col items-center gap-6 rounded-[28px] bg-gradient-to-br from-[#FB923C] via-[#F97316] to-[#EC4899] p-8 text-white md:flex-row">
              <div className="text-7xl">🏆</div>
              <div className="flex-1 text-center md:text-left">
                <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-black">NEW EVERY MONDAY</span>
                <h2 className="mt-3 text-3xl font-black">Weekly challenge</h2>
                <p className="mt-1 text-lg text-white/90">{weeklyTitle ? <>This week: <b>{weeklyTitle}</b></> : "A new problem every Monday."} Be the first to solve it and win the most coins!</p>
              </div>
              <Link href="/weekly-challenge" data-codo="See this week's problem and try to win! 🏆" className="rounded-2xl border-b-[6px] border-[#E0A800] bg-[#FFD84D] px-7 py-4 font-black text-[#7C2D12]">See this week →</Link>
            </div>
          )}
        </div>

        {/* Upgrade band */}
        <div className="mt-12 flex flex-col items-center gap-6 rounded-[28px] bg-[#7C3AED] p-8 text-white md:flex-row">
          <div className="text-6xl">🚀</div>
          <div className="flex-1 text-center md:text-left">
            <h2 className="text-2xl font-black">Ready for the full course?</h2>
            <p className="text-white/85">Every lesson, quizzes, coding exercises, medals, live classes and a certificate.</p>
          </div>
          <Link href="/pricing" className="rounded-2xl border-b-[6px] border-[#E0A800] bg-[#FFD84D] px-7 py-4 font-black text-[#7C2D12]">See plans →</Link>
        </div>
      </div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-[24px] border-2 border-dashed border-[#DDD6FE] bg-white p-8 text-center font-bold text-[#6B7280]">{text}</p>;
}
