import Link from "next/link";
import type { HomeCourse } from "@/app/services/home.service";
import CourseIcon from "@/components/site/CourseIcon";

// Bright card colours, used in turn.
export const CARD_PALETTE = [
  { bg: "bg-[#EDE9FE]", edge: "border-[#C4B5FD]", ink: "text-[#6D28D9]", btn: "bg-[#7C3AED] border-[#5B21B6]" },
  { bg: "bg-[#E0F2FE]", edge: "border-[#7DD3FC]", ink: "text-[#0369A1]", btn: "bg-[#0EA5E9] border-[#0369A1]" },
  { bg: "bg-[#FFEDD5]", edge: "border-[#FDBA74]", ink: "text-[#C2410C]", btn: "bg-[#F97316] border-[#C2410C]" },
  { bg: "bg-[#DCFCE7]", edge: "border-[#86EFAC]", ink: "text-[#15803D]", btn: "bg-[#22C55E] border-[#15803D]" },
  { bg: "bg-[#FCE7F3]", edge: "border-[#F9A8D4]", ink: "text-[#BE185D]", btn: "bg-[#EC4899] border-[#BE185D]" },
];

/** Total course time: from lesson durations, else the admin-entered hours. */
function fmtTime(secs: number, hours: number): string {
  if (secs > 0) {
    const h = Math.floor(secs / 3600), m = Math.round((secs % 3600) / 60);
    return h ? `${h}h ${m}m` : `${Math.max(1, m)} min`;
  }
  return hours > 0 ? `${hours} hrs` : "—";
}

/** One bright course card: View course · Try free · Subscribe. */
export default function CourseCard({ course: c, index }: { course: HomeCourse; index: number }) {
  const p = CARD_PALETTE[index % CARD_PALETTE.length];
  const href = `/courses/${encodeURIComponent(c.id)}`;
  return (
    <article className={`${p.bg} ${p.edge} rounded-[28px] border-2 border-b-8 p-6 flex flex-col hover:-translate-y-1 transition-transform`}>
      <Link href={href} className="flex items-start gap-4">
        <CourseIcon icon={c.icon} color={c.color} />
        <div className="min-w-0">
          {c.category && <span className={`text-xs font-black uppercase tracking-wider ${p.ink}`}>{c.category}</span>}
          <h3 className="text-xl font-black text-[#1E1B4B] leading-tight hover:underline">{c.title}</h3>
        </div>
      </Link>
      {c.subtitle && <p className="mt-3 text-[#4B5563] leading-relaxed line-clamp-3">{c.subtitle}</p>}

      {/* Course facts, like the mobile and desktop apps: time · students · lessons · quizzes */}
      <div className="mt-4 grid grid-cols-2 gap-2 text-sm font-bold text-[#374151]">
        <span className="rounded-xl bg-white px-3 py-2">⏱ {fmtTime(c.totalDurationSeconds, c.totalHours)}</span>
        <span className="rounded-xl bg-white px-3 py-2">🎓 {c.studentCount} student{c.studentCount === 1 ? "" : "s"}</span>
        <span className="rounded-xl bg-white px-3 py-2">🎬 {c.lessonCount} lesson{c.lessonCount === 1 ? "" : "s"}</span>
        <span className="rounded-xl bg-white px-3 py-2">📝 {c.quizCount} quiz{c.quizCount === 1 ? "" : "zes"}</span>
        <span className="rounded-xl bg-white px-3 py-2">💻 {c.exerciseCount} exercise{c.exerciseCount === 1 ? "" : "s"}</span>
        {c.hasCert && <span className="rounded-xl bg-white px-3 py-2">🎓 Test &amp; Certificate</span>}
      </div>

      <div className="mt-2 flex flex-wrap gap-2 text-sm font-bold">
        {c.rating > 0 && <span className="rounded-full bg-white px-3 py-1 text-[#374151]">⭐ {c.rating.toFixed(1)}</span>}
        {c.inZenAlpha && <span className="rounded-full bg-[#FFD84D] px-3 py-1 text-[#7C2D12]">✨ In ZenAlpha</span>}
      </div>

      <div className="mt-auto pt-6 space-y-2">
        <Link href={href} className={`${p.btn} block text-center rounded-2xl border-b-[5px] px-5 py-3 font-extrabold text-white hover:brightness-110 transition-all`}>
          View course →
        </Link>
        <div className="grid grid-cols-2 gap-2">
          <Link href={`/free-learning?course=${encodeURIComponent(c.id)}`} data-codo={`Watch a free ${c.title} lesson first! 🎬 Tap “Try free”.`} className="text-center rounded-xl bg-white px-3 py-2 text-sm font-black text-[#15803D] border-2 border-white hover:border-[#86EFAC]">
            🎈 Try free
          </Link>
          <Link href={`/pricing?course=${encodeURIComponent(c.id)}`} className="text-center rounded-xl bg-white px-3 py-2 text-sm font-black text-[#6D28D9] border-2 border-white hover:border-[#C4B5FD]">
            💳 Subscribe
          </Link>
        </div>
      </div>
    </article>
  );
}
