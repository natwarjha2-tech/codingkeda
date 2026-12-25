import SectionHeading from "@/components/site/SectionHeading";

const STEPS = [
  { emoji: "🎬", title: "Watch", text: "Short, clear video lessons made for school students.", tint: "from-[#FFE4E6] to-[#FFF1F2]", ink: "text-[#BE123C]", ring: "ring-[#FECDD3]" },
  { emoji: "🧠", title: "Quiz", text: "Quick questions after every lesson to check what you learnt.", tint: "from-[#FEF3C7] to-[#FFFBEB]", ink: "text-[#B45309]", ring: "ring-[#FDE68A]" },
  { emoji: "💻", title: "Code", text: "Write real programs in Python, Java or C. Your code is checked instantly.", tint: "from-[#DCFCE7] to-[#F0FDF4]", ink: "text-[#15803D]", ring: "ring-[#BBF7D0]" },
  { emoji: "🥇", title: "Win", text: "Earn Gold, Silver and Bronze medals and coins for the top scores.", tint: "from-[#E0F2FE] to-[#F0F9FF]", ink: "text-[#0369A1]", ring: "ring-[#BAE6FD]" },
  { emoji: "⭐", title: "Level up", text: "Every activity gives XP. Every 100 XP is a new level!", tint: "from-[#EDE9FE] to-[#F5F3FF]", ink: "text-[#6D28D9]", ring: "ring-[#DDD6FE]" },
];

/** Watch → Quiz → Code → Win → Level up. */
export default function LearnLoop() {
  return (
    <section id="how" className="ck-reveal relative px-5 py-16 md:py-24 bg-white">
      <div className="max-w-7xl mx-auto">
        <SectionHeading eyebrow="🧩 How it works" title={<>Five simple steps in <span className="ck-gradient-text">every lesson</span></>} text="A rhythm kids love: watch, check, build, win and level up." className="mb-14" />

        <ol className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {/* connector line behind the steps (large screens) */}
          <div aria-hidden className="pointer-events-none absolute left-[10%] right-[10%] top-[3.25rem] hidden h-1 rounded-full bg-gradient-to-r from-[#FDA4AF] via-[#86EFAC] to-[#C4B5FD] opacity-60 lg:block" />
          {STEPS.map((s, i) => (
            <li key={s.title} className={`relative rounded-[28px] bg-gradient-to-b ${s.tint} p-6 text-center ring-1 ${s.ring}`}>
              <div className="relative mx-auto w-20 h-20 rounded-[22px] bg-white flex items-center justify-center text-5xl shadow-[0_12px_30px_-14px_rgba(30,27,75,0.35)]">
                {s.emoji}
                <span className="absolute -right-2 -top-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#1E1B4B] text-xs font-black text-white ring-4 ring-white">{i + 1}</span>
              </div>
              <h3 className={`mt-5 text-2xl font-black ${s.ink}`}>{s.title}</h3>
              <p className="mt-2 text-[#374151] leading-snug">{s.text}</p>
            </li>
          ))}
        </ol>

        <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { e: "🔥", t: "Weekly coding challenge", d: "One new problem every Monday. Be the first to solve it and win the most coins!" },
            { e: "🏆", t: "Leaderboards", d: "See your rank for every lesson quiz and exercise, and for the whole course." },
            { e: "🤖", t: "Codo, your AI helper", d: "Stuck? Ask Codo. Answers come from your own course material." },
          ].map((f) => (
            <div key={f.t} className="ck-card ck-card-hover flex gap-4 p-6">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#F6F4FC] text-3xl">{f.e}</div>
              <div>
                <h4 className="text-lg font-black text-[#1E1B4B]">{f.t}</h4>
                <p className="mt-1 text-[#4B5563]">{f.d}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
