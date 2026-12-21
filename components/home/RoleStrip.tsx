import Link from "next/link";

/**
 * "Who are you?" — separate paths for kids, parents and schools (like Khan Academy / CodeMonkey).
 * The student card is the big, highlighted one ("Start here"), and every student
 * feature is its own button that opens that tab on the student page, so kids
 * are pulled into /free-learning to explore everything.
 * (The floating Codo guide, components/site/CodoGuide.tsx, points people here.)
 */
const STUDENT = [
  { e: "🎬", t: "Free videos", href: "/free-learning?tab=videos" },
  { e: "💻", t: "Coding questions", href: "/free-learning?tab=coding" },
  { e: "📖", t: "Tutorials", href: "/free-learning?tab=tutorials" },
  { e: "🎮", t: "Puzzles", href: "/free-learning?tab=puzzles" },
  { e: "🧪", t: "Code playground", href: "/free-learning?tab=playground" },
  { e: "🔥", t: "Weekly challenge", href: "/free-learning?tab=weekly" },
  { e: "🥇", t: "Medals, coins & XP", href: "/free-learning" },
  { e: "🤖", t: "Codo AI helper", href: "/free-learning" },
];

const PARENT = ["🛡️ Parent verification", "📊 Progress & weekly report", "🎯 Real skills, step by step", "🤖 Safe AI help", "🎓 Certificates", "📱 Phone + 💻 computer apps", "🎁 One simple price"];

const SCHOOL = ["📚 Curriculum by class", "🧑‍🏫 Less work for teachers", "📊 Progress tracking", "🎉 Medals & leaderboards", "🔴 Live classes", "🛡️ Safe for children", "🆓 Free demo"];

export default function RoleStrip() {
  return (
    <section id="role-strip" aria-label="Choose your path" className="px-5 pb-10">
      <div className="max-w-7xl mx-auto">
        <h2 className="mb-5 text-center text-2xl md:text-3xl font-black text-[#1E1B4B]">Who are you? 👋 <span className="text-[#6B7280] font-extrabold text-lg md:text-xl">Pick one to explore</span></h2>

        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr_1fr] gap-5">
          {/* Student — the main path */}
          <div className="role-glow relative rounded-[28px] border-2 border-b-8 border-[#86EFAC] bg-[#DCFCE7] p-6">
            <span className="absolute -top-3 left-6 rounded-full bg-[#FFD84D] px-3 py-1 text-xs font-black text-[#7C2D12] shadow">👉 Start here · 100% free</span>
            <div className="flex items-center gap-3">
              <span className="w-14 h-14 rounded-full bg-white flex items-center justify-center text-3xl shadow-sm">🧒</span>
              <div>
                <h3 className="text-2xl font-black text-[#1E1B4B]">I&apos;m a student</h3>
                <p className="text-[#374151]">Watch, code, play and win medals. No payment needed.</p>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STUDENT.map((s) => (
                <Link key={s.t} href={s.href} className="flex flex-col items-center gap-1 rounded-2xl bg-white px-2 py-3 text-center text-xs font-black text-[#15803D] transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="text-2xl">{s.e}</span>{s.t}
                </Link>
              ))}
            </div>
            <Link href="/free-learning" data-codo="Are you a student? 🧒 Tap here! Videos, coding, puzzles… all free!" className="role-cta mt-5 flex items-center justify-center gap-2 rounded-2xl border-b-[6px] border-[#15803D] bg-[#22C55E] px-5 py-3.5 text-lg font-black text-white hover:brightness-110">
              Start free and explore everything <span className="role-arrow inline-block">→</span>
            </Link>
          </div>

          {/* Parent */}
          {/* Plain anchor (like "#courses" in pricing): next/link did not scroll to a section on the same page. */}
          <a href="#parents" data-codo="Parents 👨‍👩‍👧 tap here to see how we keep kids safe and track progress!" className="group flex flex-col rounded-[28px] border-2 border-b-8 border-[#FDE68A] bg-[#FFF7E6] p-6 hover:-translate-y-1 transition-transform">
            <div className="flex items-center gap-3">
              <span className="w-14 h-14 rounded-full bg-white flex items-center justify-center text-3xl shadow-sm">👨‍👩‍👧</span>
              <h3 className="text-2xl font-black text-[#1E1B4B]">I&apos;m a parent</h3>
            </div>
            <p className="mt-3 text-[#374151]">Safe, structured learning you can track, at one simple price.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {PARENT.map((p) => <li key={p} className="rounded-full bg-white px-3 py-1 text-xs font-black text-[#374151]">{p}</li>)}
            </ul>
            <span className="mt-auto pt-5"><span className="inline-block rounded-2xl border-b-[5px] border-[#B45309] bg-[#F59E0B] px-5 py-2.5 font-black text-white">Why parents choose us →</span></span>
          </a>

          {/* School */}
          <Link href="/for-schools" data-codo="Teachers and schools 🏫 tap here for the school programme and a free demo!" className="group flex flex-col rounded-[28px] border-2 border-b-8 border-[#7DD3FC] bg-[#E0F2FE] p-6 hover:-translate-y-1 transition-transform">
            <div className="flex items-center gap-3">
              <span className="w-14 h-14 rounded-full bg-white flex items-center justify-center text-3xl shadow-sm">🏫</span>
              <h3 className="text-2xl font-black text-[#1E1B4B]">I&apos;m a school</h3>
            </div>
            <p className="mt-3 text-[#374151]">A ready-made coding programme for Class 1 to 12.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {SCHOOL.map((p) => <li key={p} className="rounded-full bg-white px-3 py-1 text-xs font-black text-[#374151]">{p}</li>)}
            </ul>
            <span className="mt-auto pt-5"><span className="inline-block rounded-2xl border-b-[5px] border-[#0369A1] bg-[#0EA5E9] px-5 py-2.5 font-black text-white">See programme &amp; free demo →</span></span>
          </Link>
        </div>
      </div>
      <style>{`
@keyframes roleGlow{0%,100%{box-shadow:0 0 0 0 rgba(34,197,94,.0)}50%{box-shadow:0 0 0 8px rgba(34,197,94,.18)}}
@keyframes roleNudge{0%,100%{transform:translateX(0)}50%{transform:translateX(5px)}}
.role-glow{animation:roleGlow 2.6s ease-in-out infinite}
.role-arrow{animation:roleNudge 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.role-glow,.role-arrow{animation:none}}
`}</style>
    </section>
  );
}
