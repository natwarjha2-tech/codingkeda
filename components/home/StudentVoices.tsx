import { connection } from "next/server";
import { getSocialProof } from "@/app/services/social-proof.service";
import SectionHeading from "@/components/site/SectionHeading";

const stars = (v: number) => {
  const full = Math.round(v);
  return "★".repeat(full) + "☆".repeat(5 - full);
};

/**
 * Real ratings and student reviews from the apps, laid out like Google /
 * Trustpilot / Coursera: a centred rating strip under the title, then the
 * review cards centred and equal height (1, 2 or 3 per row depending on how
 * many there are). Sits just before pricing, so visitors see proof before the
 * price. Hidden when there is nothing real to show.
 */
export default async function StudentVoices() {
  await connection();
  const p = await getSocialProof();
  if (p.ratingCount === 0 && p.reviews.length === 0) return null;

  return (
    <section id="reviews" className="ck-reveal relative overflow-hidden px-5 py-16 md:py-24 bg-gradient-to-b from-[#F5F3FF] to-[#FCFBFF]">
      <div aria-hidden className="ck-dots ck-fade-mask pointer-events-none absolute inset-0" />
      <div className="relative max-w-6xl mx-auto">
        <SectionHeading eyebrow="💜 Reviews" title={<>Kids <span className="ck-gradient-text">love</span> learning here</>} text="What students say after their lessons." />

        {/* Rating summary: one centred strip under the title (like Google / Trustpilot) */}
        {p.ratingCount > 0 && (
          <div className="mx-auto mt-8 flex w-fit flex-wrap items-center justify-center gap-x-5 gap-y-2 rounded-full bg-white px-6 py-3 shadow-[0_4px_16px_rgba(76,29,149,0.08)] ring-1 ring-[#EDE9FE]">
            <span className="text-3xl font-black leading-none text-[#1E1B4B]">{p.avgRating.toFixed(1)}</span>
            <span className="text-xl leading-none tracking-wider text-[#F59E0B]" aria-label={`${p.avgRating.toFixed(1)} out of 5 stars`}>{stars(p.avgRating)}</span>
            <span className="h-6 w-px bg-[#E5E7EB]" aria-hidden />
            <span className="text-sm font-bold text-[#4B5563]">Based on <b className="text-[#1E1B4B]">{p.ratingCount}</b> review{p.ratingCount === 1 ? "" : "s"}</span>
            <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-black text-[#15803D]">✓ Real students</span>
          </div>
        )}

        {/* Review cards: centred, equal height, columns follow how many there are */}
        {p.reviews.length > 0 && (
          <div className={`mx-auto mt-10 grid grid-cols-1 gap-6 ${
            p.reviews.length === 1 ? "max-w-xl" : p.reviews.length === 2 ? "max-w-4xl sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3"}`}>
            {p.reviews.map((r, i) => {
              const initial = (r.name || "S").trim().charAt(0).toUpperCase();
              const where = r.lessonTitle && !/app rating/i.test(r.lessonTitle) ? `on “${r.lessonTitle}”` : "about the CodingKida app";
              return (
                <figure key={i} className="relative flex h-full flex-col rounded-[24px] bg-white p-6 shadow-[0_8px_24px_-8px_rgba(76,29,149,0.14)] ring-1 ring-[#EDE9FE] transition hover:-translate-y-1">
                  <span aria-hidden className="absolute right-5 top-3 font-serif text-6xl leading-none text-[#EDE9FE]">&rdquo;</span>
                  <div className="text-[#F59E0B] text-base tracking-wider" aria-label={`${r.rating} out of 5 stars`}>{stars(r.rating)}</div>
                  <blockquote className="mt-3 flex-1 text-[17px] font-semibold leading-relaxed text-[#374151]">{r.text}</blockquote>
                  <figcaption className="mt-5 flex items-center gap-3 border-t border-[#F1EFF8] pt-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] font-black text-white">{initial}</span>
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-black text-[#1E1B4B]">{r.name}<span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-black text-[#15803D]">✓ Student</span></span>
                      <span className="block truncate text-xs font-semibold text-[#6B7280]">{where}</span>
                    </span>
                  </figcaption>
                </figure>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
