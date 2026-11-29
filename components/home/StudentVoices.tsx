import { connection } from "next/server";
import { getSocialProof } from "@/app/services/social-proof.service";

const stars = (v: number) => {
  const full = Math.round(v);
  return "★".repeat(full) + "☆".repeat(5 - full);
};

/**
 * Real ratings and student reviews from the apps, laid out like Coursera /
 * Udemy / Google reviews: one big rating summary on the left, the review
 * cards on the right. Sits just before pricing, so visitors see proof before
 * the price. Hidden when there is nothing real to show.
 */
export default async function StudentVoices() {
  await connection();
  const p = await getSocialProof();
  if (p.ratingCount === 0 && p.reviews.length === 0) return null;

  return (
    <section id="reviews" className="px-5 py-16 bg-[#F5F3FF]">
      <div className="max-w-7xl mx-auto">
        <h2 className="text-center text-3xl md:text-5xl font-black text-[#1E1B4B]">Kids love learning here 💜</h2>
        <p className="mt-3 text-center text-lg text-[#6B7280]">What students say after their lessons.</p>

        <div className="mt-10 grid grid-cols-1 lg:grid-cols-[300px_1fr] gap-6 items-start">
          {/* Rating summary */}
          {p.ratingCount > 0 && (
            <div className="rounded-[28px] bg-white border-2 border-[#EDE9FE] border-b-[6px] p-7 text-center lg:sticky lg:top-24">
              <div className="text-6xl font-black text-[#1E1B4B]">{p.avgRating.toFixed(1)}</div>
              <div className="mt-1 text-2xl tracking-wider text-[#F59E0B]" aria-label={`${p.avgRating.toFixed(1)} out of 5 stars`}>{stars(p.avgRating)}</div>
              <div className="mt-2 font-black text-[#374151]">Based on {p.ratingCount} review{p.ratingCount === 1 ? "" : "s"}</div>
              <p className="mt-4 rounded-2xl bg-[#F5F3FF] px-4 py-3 text-xs font-bold text-[#6B7280]">✅ Real ratings from students in the CodingKida apps.</p>
            </div>
          )}

          {/* Review cards */}
          {p.reviews.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {p.reviews.map((r, i) => {
                const initial = (r.name || "S").trim().charAt(0).toUpperCase();
                const where = r.lessonTitle && !/app rating/i.test(r.lessonTitle) ? `on “${r.lessonTitle}”` : "about the CodingKida app";
                return (
                  <figure key={i} className="flex flex-col rounded-[24px] bg-white border-2 border-[#EDE9FE] border-b-[6px] p-6">
                    <div className="text-[#F59E0B] text-lg" aria-label={`${r.rating} out of 5 stars`}>{stars(r.rating)}</div>
                    <blockquote className="mt-3 flex-1 text-lg text-[#374151] leading-relaxed">“{r.text}”</blockquote>
                    <figcaption className="mt-5 flex items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7C3AED] to-[#EC4899] font-black text-white">{initial}</span>
                      <span className="min-w-0">
                        <span className="block text-sm font-black text-[#1E1B4B]">{r.name} <span className="ml-1 rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-black text-[#15803D]">✓ Student</span></span>
                        <span className="block truncate text-xs font-bold text-[#6B7280]">{where}</span>
                      </span>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
