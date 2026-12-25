import Link from "next/link";
import SectionHeading from "@/components/site/SectionHeading";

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
    <section id="role-strip" aria-label="Choose your path" className="ck-reveal px-5 py-14 md:py-16">
      <div className="max-w-7xl mx-auto">
        <SectionHeading eyebrow="👋 Choose your path" title={<>Who are <span className="ck-gradient-text">you</span>?</>} text="Pick one to explore. Everything for students starts free." className="mb-10" />

        <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr_1fr] gap-6">
          {/* Student — the main path */}
          <div className="role-glow relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#ECFDF5] via-white to-[#F0FDF4] p-7 ring-1 ring-[#BBF7D0] shadow-[0_24px_60px_-30px_rgba(22,163,74,0.55)]">
            <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#86EFAC]/30 blur-2xl" />
            <span className="absolute right-5 top-5 rounded-full bg-[#FFD84D] px-3 py-1 text-xs font-black text-[#7C2D12] shadow-sm">👉 Start here · 100% free</span>
            <div className="relative flex items-center gap-4">
              <span className="w-16 h-16 rounded-2xl bg-white flex items-center justify-center text-4xl shadow-md ring-1 ring-[#DCFCE7]">🧒</span>
              <div>
                <h3 className="text-2xl font-black text-[#1E1B4B]">I&apos;m a student</h3>
                <p className="text-[#4B5563]">Watch, code, play and win medals. No payment needed.</p>
              </div>
            </div>
            <div className="relative mt-6 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {STUDENT.map((s) => (
                <Link key={s.t} href={s.href} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white px-2 py-3.5 text-center text-xs font-black text-[#166534] ring-1 ring-[#DCFCE7] shadow-sm transition hover:-translate-y-0.5 hover:ring-[#86EFAC]">
                  <span className="text-2xl">{s.e}</span>{s.t}
                </Link>
              ))}
            </div>
            <Link href="/free-learning" data-codo="Are you a student? 🧒 Tap here! Videos, coding, puzzles… all free!" className="role-cta ck-btn ck-btn-green relative mt-6 w-full text-lg">
              Start free and explore everything <span className="role-arrow inline-block">→</span>
            </Link>
          </div>

          {/* Parent */}
          {/* Plain anchor (like "#courses" in pricing): next/link did not scroll to a section on the same page. */}
          <a href="#parents" data-codo="Parents 👨‍👩‍👧 tap here to see how we keep kids safe and track progress!" className="group flex flex-col rounded-[28px] bg-white p-7 ring-1 ring-[#FDE68A] shadow-[0_20px_50px_-30px_rgba(217,119,6,0.5)] transition hover:-translate-y-1">
            <span className="w-16 h-16 rounded-2xl bg-[#FFF7E6] flex items-center justify-center text-4xl ring-1 ring-[#FDE68A]">👨‍👩‍👧</span>
            <h3 className="mt-5 text-2xl font-black text-[#1E1B4B]">I&apos;m a parent</h3>
            <p className="mt-2 text-[#4B5563]">Safe, structured learning you can track, at one simple price.</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {PARENT.map((p) => <li key={p} className="rounded-full bg-[#FFFBEB] px-3 py-1 text-xs font-black text-[#78350F] ring-1 ring-[#FDE68A]">{p}</li>)}
            </ul>
            <span className="mt-auto pt-6 font-black text-[#B45309]">Why parents choose us <span className="inline-block transition-transform group-hover:translate-x-1">→</span></span>
          </a>

          {/* School */}
          <Link href="/for-schools" data-codo="Teachers and schools 🏫 tap here for the school programme and a free demo!" className="group flex flex-col rounded-[28px] bg-white p-7 ring-1 ring-[#BAE6FD] shadow-[0_20px_50px_-30px_rgba(2,132,199,0.5)] transition hover:-translate-y-1">
            <span className="w-16 h-16 rounded-2xl bg-[#E0F2FE] flex items-center justify-center text-4xl ring-1 ring-[#BAE6FD]">🏫</span>
            <h3 className="mt-5 text-2xl font-black text-[#1E1B4B]">I&apos;m a school</h3>
            <p className="mt-2 text-[#4B5563]">A ready-made coding programme for Class 1 to 12.</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {SCHOOL.map((p) => <li key={p} className="rounded-full bg-[#F0F9FF] px-3 py-1 text-xs font-black text-[#075985] ring-1 ring-[#BAE6FD]">{p}</li>)}
            </ul>
            <span className="mt-auto pt-6 font-black text-[#0369A1]">See programme &amp; free demo <span className="inline-block transition-transform group-hover:translate-x-1">→</span></span>
          </Link>
        </div>
      </div>
      <style>{`
@keyframes roleGlow{0%,100%{box-shadow:0 24px 60px -30px rgba(22,163,74,.55),0 0 0 0 rgba(34,197,94,0)}50%{box-shadow:0 24px 60px -30px rgba(22,163,74,.55),0 0 0 6px rgba(34,197,94,.14)}}
@keyframes roleNudge{0%,100%{transform:translateX(0)}50%{transform:translateX(5px)}}
.role-glow{animation:roleGlow 2.8s ease-in-out infinite}
.role-arrow{animation:roleNudge 1.2s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.role-glow,.role-arrow{animation:none}}
`}</style>
    </section>
  );
}
