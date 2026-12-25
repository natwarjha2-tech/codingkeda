import Link from "next/link";

const POINTS = [
  { e: "🛡️", t: "Parent verification", d: "Children's profiles are verified with a parent's email or phone before full access." },
  { e: "📊", t: "Progress you can see", d: "Lessons watched, quiz scores, exercises solved and a weekly report in the app." },
  { e: "🎯", t: "Real skills, step by step", d: "A clear path from first program to problem solving, matched to the child's class." },
  { e: "🤖", t: "Safe AI help", d: "The AI helper answers from the course material, so explanations stay on topic." },
];

/** For parents: safety and progress. */
export default function ParentsSection() {
  return (
    <section id="parents" className="ck-reveal relative scroll-mt-20 overflow-hidden px-5 py-16 md:py-24 bg-gradient-to-br from-[#FFF7E6] via-[#FFFBF2] to-[#FEF3C7]">
      <div aria-hidden className="pointer-events-none absolute -left-24 top-10 h-72 w-72 rounded-full bg-[#FDE68A]/50 blur-3xl" />
      <div className="relative max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-5 gap-12 items-center">
        <div className="lg:col-span-2">
          <span className="ck-eyebrow !text-[#B45309] !border-[#FDE68A]">👨‍👩‍👧 For parents</span>
          <h2 className="mt-4 text-3xl md:text-[2.75rem] font-black text-[#1E1B4B] leading-[1.1]">Screen time that builds <span className="ck-gradient-text">real skills</span></h2>
          <p className="mt-5 text-lg leading-relaxed text-[#5B5F77]">
            Your child learns at their own pace on a phone or a computer. You can see how they are doing at any time.
          </p>
          {/* Parent controls: switch chat on/off and weekly reports (link sent to the parent email). */}
          <Link href="/parent/controls" className="ck-btn ck-btn-primary mt-7">
            🔒 Parent controls
          </Link>
          <p className="mt-3 text-sm text-[#6B7280]">Turn chat on or off and manage the weekly report for your child.</p>
        </div>
        <div className="lg:col-span-3 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {POINTS.map((p, i) => (
            <div key={p.t} className={`ck-card ck-card-hover p-6 ${i % 2 ? "sm:translate-y-6" : ""}`}>
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#FFF7E6] text-3xl ring-1 ring-[#FDE68A]">{p.e}</div>
              <h3 className="mt-4 text-lg font-black text-[#1E1B4B]">{p.t}</h3>
              <p className="mt-1.5 leading-relaxed text-[#4B5563]">{p.d}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
