import Link from "next/link";
import type { HomeCourse } from "@/app/services/home.service";
import CourseIcon from "@/components/site/CourseIcon";

// Card accent colours, used in turn (soft top band + matching button).
export const CARD_PALETTE = [
  { bg: "from-[#EDE9FE] to-[#F5F3FF]", ring: "hover:ring-[#C4B5FD]", ink: "text-[#6D28D9]", btn: "from-[#8B5CF6] to-[#6D28D9] shadow-[0_4px_0_#4C1D95]" },
  { bg: "from-[#E0F2FE] to-[#F0F9FF]", ring: "hover:ring-[#7DD3FC]", ink: "text-[#0369A1]", btn: "from-[#38BDF8] to-[#0284C7] shadow-[0_4px_0_#075985]" },
  { bg: "from-[#FFEDD5] to-[#FFF7ED]", ring: "hover:ring-[#FDBA74]", ink: "text-[#C2410C]", btn: "from-[#FB923C] to-[#EA580C] shadow-[0_4px_0_#9A3412]" },
  { bg: "from-[#DCFCE7] to-[#F0FDF4]", ring: "hover:ring-[#86EFAC]", ink: "text-[#15803D]", btn: "from-[#4ADE80] to-[#16A34A] shadow-[0_4px_0_#166534]" },
  { bg: "from-[#FCE7F3] to-[#FDF2F8]", ring: "hover:ring-[#F9A8D4]", ink: "text-[#BE185D]", btn: "from-[#F472B6] to-[#DB2777] shadow-[0_4px_0_#9D174D]" },
];

/** Total course time: from lesson durations, else the admin-entered hours. */
function fmtTime(secs: number, hours: number): string {
  if (secs > 0) {
    const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
    return h ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
  }
  return hours > 0 ? `${hours} hrs` : "—";
}

/** One course card: View course · Try free · Subscribe. */
export default function CourseCard({ course: c, index }: { course: HomeCourse; index: number }) {
  const p = CARD_PALETTE[index % CARD_PALETTE.length];
  const href = `/courses/${encodeURIComponent(c.id)}`;
  const facts = [
    { e: "⏱", t: fmtTime(c.totalDurationSeconds, c.totalHours) },
    { e: "🎓", t: `${c.studentCount} student${c.studentCount === 1 ? "" : "s"}` },
    { e: "🎬", t: `${c.lessonCount} lesson${c.lessonCount === 1 ? "" : "s"}` },
    { e: "📝", t: `${c.quizCount} quiz${c.quizCount === 1 ? "" : "zes"}` },
    { e: "💻", t: `${c.exerciseCount} exercise${c.exerciseCount === 1 ? "" : "s"}` },
    ...(c.hasCert ? [{ e: "🏅", t: "Test & Certificate" }] : []),
  ];
  return (
    <article className={`group flex flex-col overflow-hidden rounded-[28px] bg-white ring-1 ring-[#ECE8F8] shadow-[0_1px_2px_rgba(30,27,75,0.05),0_18px_40px_-22px_rgba(76,29,149,0.35)] transition duration-300 hover:-translate-y-1 ${p.ring}`}>
      {/* Accent band with icon + title */}
      <Link href={href} className={`relative flex items-start gap-4 bg-gradient-to-br ${p.bg} px-6 pt-6 pb-5`}>
        <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-60" />
        <div className="relative transition-transform duration-300 group-hover:scale-105"><CourseIcon icon={c.icon} color={c.color} /></div>
        <div className="relative min-w-0">
          {c.category && <span className={`text-[11px] font-black uppercase tracking-[0.12em] ${p.ink}`}>{c.category}</span>}
          <h3 className="text-xl font-black leading-tight text-[#1E1B4B] group-hover:underline decoration-2 underline-offset-4">{c.title}</h3>
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs font-black">
            {c.rating > 0 && <span className="rounded-full bg-white/90 px-2.5 py-0.5 text-[#92400E] ring-1 ring-[#FDE68A]">⭐ {c.rating.toFixed(1)}</span>}
            {c.inZenAlpha && <span className="rounded-full bg-[#FFD84D] px-2.5 py-0.5 text-[#7C2D12]">✨ In ZenAlpha</span>}
          </div>
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-6 pb-6">
        {c.subtitle && <p className="mt-4 leading-relaxed text-[#4B5563] line-clamp-3">{c.subtitle}</p>}

        {/* Course facts, like the mobile and desktop apps: time · students · lessons · quizzes */}
        <ul className="mt-4 grid grid-cols-2 gap-x-3 gap-y-2 text-sm font-bold text-[#374151]">
          {facts.map((f) => (
            <li key={f.t} className="flex items-center gap-2"><span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F6F4FC] text-sm">{f.e}</span><span className="truncate">{f.t}</span></li>
          ))}
        </ul>

        <div className="mt-auto pt-6 space-y-2.5">
          <Link href={href} className={`block rounded-2xl bg-gradient-to-br ${p.btn} px-5 py-3 text-center font-extrabold text-white transition hover:-translate-y-0.5 hover:brightness-110`}>
            View course →
          </Link>
          <div className="grid grid-cols-2 gap-2.5">
            <Link href={`/free-learning?course=${encodeURIComponent(c.id)}`} data-codo={`Watch a free ${c.title} lesson first! 🎬 Tap “Try free”.`} className="rounded-xl bg-[#F0FDF4] px-3 py-2.5 text-center text-sm font-black text-[#15803D] ring-1 ring-[#BBF7D0] transition hover:ring-[#86EFAC]">
              🎈 Try free
            </Link>
            <Link href={`/pricing?course=${encodeURIComponent(c.id)}`} className="rounded-xl bg-[#F5F3FF] px-3 py-2.5 text-center text-sm font-black text-[#6D28D9] ring-1 ring-[#DDD6FE] transition hover:ring-[#C4B5FD]">
              💳 Subscribe
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
