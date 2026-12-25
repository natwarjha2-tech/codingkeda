import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { getPublicCourse } from "@/app/services/home.service";
import { PLAN_LIST_PRICE, PLAN_OFF_PERCENT, PLAN_PRICE, ACCESS_DAYS, COUPON_MAX_PERCENT, ZENALPHA_NAME, rupees, priceFor, ownTerms, singleBase, ZEN_SINGLE_TERMS, SUBJECT_TERMS } from "@/app/lib/pricing";
import { ZENALPHA_FEATURES, SUBJECT_FEATURES } from "@/components/home/KidsPricing";

export const metadata: Metadata = {
  title: "Plans and pricing | CodingKida",
  description: `One simple price: ${rupees(PLAN_PRICE)} for ${Math.round(ACCESS_DAYS / 30)} months of full access. Compare free and paid.`,
  alternates: { canonical: "/pricing" },
};

const months = Math.round(ACCESS_DAYS / 30);
type Props = { searchParams: Promise<{ course?: string }> };

const COMPARE: { f: string; free: string; paid: string }[] = [
  { f: "Free sample video lessons", free: "✅", paid: "✅" },
  { f: "Free tutorials, puzzles and code playground", free: "✅", paid: "✅" },
  { f: "Weekly coding challenge", free: "👀 View", paid: "✅ Solve + win" },
  { f: "Every lesson video in the course", free: "—", paid: "✅" },
  { f: "Quizzes after every lesson", free: "—", paid: "✅" },
  { f: "Coding exercises checked by the computer", free: "—", paid: "✅" },
  { f: "Medals, coins, XP and leaderboards", free: "—", paid: "✅" },
  { f: "AI doubt helper (Codo)", free: "—", paid: "✅" },
  { f: "Download videos to learn offline", free: "—", paid: "✅" },
  { f: "Certificate when you finish", free: "—", paid: "✅" },
];

export default async function PricingPage({ searchParams }: Props) {
  await connection();
  const { course: courseId } = await searchParams;
  const course = courseId ? await getPublicCourse(courseId) : null;
  // A course that is part of ZenAlpha is sold as the ZenAlpha plan (same as the payment page).
  const singleHref = course ? `/payment?courseId=${encodeURIComponent(course.id)}` : "/courses";
  // One subject: the picked course's own price, else "from ₹249" (the lowest single-subject price).
  const singlePrice: CardPrice = course && !course.inZenAlpha
    ? priceFor(0, ownTerms(course), singleBase(false, course.title))
    : { price: ZEN_SINGLE_TERMS.price, listPrice: ZEN_SINGLE_TERMS.listPrice, offPercent: ZEN_SINGLE_TERMS.offPercent, from: true };

  return (
    <KidsPage>
      <PageHeader
        badge="💳 Simple, fair prices"
        title={<>One price. <span className="text-[#7C3AED]">Everything</span> unlocked.</>}
        text={`Pay once for ${months} months of full access. No monthly bills, and it does not renew by itself.`}
      />

      <section className="px-5 py-12">
        <div className="max-w-5xl mx-auto">
          {course && (
            <p className="mb-6 rounded-2xl bg-[#F5F3FF] border-2 border-[#DDD6FE] px-5 py-3 font-bold text-center">
              You picked <b>{course.title}</b>{course.inZenAlpha ? ` — it is part of the ${ZENALPHA_NAME} plan.` : "."}
            </p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-7 items-stretch">
            <PlanCard
              highlight
              badge="⭐ Best value"
              title={`${ZENALPHA_NAME} plan ⚡`}
              text="4 subjects in one plan: AI, Cyber Safety, Robotics and GreenTech."
              features={ZENALPHA_FEATURES}
              price={{ price: PLAN_PRICE, listPrice: PLAN_LIST_PRICE, offPercent: PLAN_OFF_PERCENT }}
              href="/payment"
              cta={`Choose ${ZENALPHA_NAME} →`}
            />
            <PlanCard
              badge={course && !course.inZenAlpha ? "👉 Your pick" : undefined}
              title={course && !course.inZenAlpha ? course.title : "One subject 📘"}
              text={course && !course.inZenAlpha ? "Full access to this one course." : "Pick any one course: C, DSA, AI, Cyber Safety, Robotics or Green Technology."}
              features={SUBJECT_FEATURES}
              price={singlePrice}
              priceNote={course && !course.inZenAlpha ? undefined : <>AI, Cyber Safety, Robotics, Green Technology: <b>{rupees(ZEN_SINGLE_TERMS.price)}</b> · C, DSA: <b>{rupees(SUBJECT_TERMS.price)}</b></>}
              href={course?.inZenAlpha ? "/payment" : singleHref}
              cta={course && !course.inZenAlpha ? "Choose this course →" : "Pick a course →"}
            />
          </div>
          <p className="mt-6 text-center text-sm text-[#6B7280]">
            Coupons from CK Mall take up to {COUPON_MAX_PERCENT}% off at checkout. One plan gives access to one student account; a parent can pay for their child.
          </p>
        </div>
      </section>

      <section className="px-5 pb-12">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-3xl font-black text-center">Free vs paid</h2>
          <div className="ck-card mt-6 overflow-hidden">
            <table className="w-full text-left">
              <thead className="bg-[#F5F3FF]">
                <tr>
                  <th className="px-5 py-4 font-black">What you get</th>
                  <th className="px-5 py-4 font-black text-center text-[#15803D]">Free</th>
                  <th className="px-5 py-4 font-black text-center text-[#6D28D9]">Plan</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE.map((r, i) => (
                  <tr key={r.f} className={i % 2 ? "bg-[#FAFAFF]" : ""}>
                    <td className="px-5 py-3 font-semibold text-[#374151]">{r.f}</td>
                    <td className="px-5 py-3 text-center font-bold">{r.free}</td>
                    <td className="px-5 py-3 text-center font-bold">{r.paid}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-center text-sm text-[#6B7280]">
            🌐📱💻 One plan works everywhere: the website, the phone app and the computer app, with the same lessons, quizzes and exercises.
          </p>
        </div>
      </section>

      <section className="px-5 pb-16">
        <div className="max-w-3xl mx-auto">
          <h2 className="text-3xl font-black text-center">Payment questions</h2>
          <div className="mt-6 space-y-3">
            {[
              { q: "Does it renew automatically?", a: `No. You pay once and get ${months} months. Near the end you can buy again if you want to continue.` },
              { q: "What happens when my plan ends?", a: "Free lessons, tutorials and the playground stay open. Paid lessons lock until you renew. Your coins, medals and progress are kept." },
              { q: "How do I pay?", a: "By UPI, card or net banking through Razorpay, a secure payment provider. We never see your card details." },
              { q: "My payment went through but the course is locked", a: "Activation can take a minute after the bank confirms. If it still is not unlocked after 10 minutes, contact us with your order details." },
              { q: "Can I get a refund?", a: "Please read the refunds section of our Terms." },
            ].map((f) => (
              <details key={f.q} className="group rounded-[20px] border-2 border-[#EDE9FE] bg-white px-6 py-4 open:bg-[#F5F3FF]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-black">
                  {f.q}
                  <span className="w-8 h-8 shrink-0 rounded-full bg-[#7C3AED] text-white flex items-center justify-center transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[#4B5563]">
                  {f.a} {f.q.startsWith("Can I get") && <Link href="/terms#refunds" className="font-black text-[#7C3AED] underline">Read the refund policy</Link>}
                </p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </KidsPage>
  );
}

type CardPrice = { price: number; listPrice: number; offPercent: number; from?: boolean };

function PlanCard({ highlight = false, badge, title, text, features, price, priceNote, href, cta }: {
  highlight?: boolean; badge?: string; title: string; text: string; features: string[];
  price: CardPrice; priceNote?: React.ReactNode; href: string; cta: string;
}) {
  return (
    <div className={`relative flex flex-col overflow-hidden rounded-[32px] p-8 ${
      highlight
        ? "bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] text-white shadow-[0_40px_80px_-35px_rgba(109,40,217,0.9)] ring-1 ring-white/10"
        : "ck-card"
    }`}>
      {highlight && <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#F0ABFC]/25 blur-3xl" />}
      {badge
        ? <span className="relative w-fit rounded-full bg-[#FFD84D] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#7C2D12] shadow">{badge}</span>
        : <span className="relative w-fit rounded-full bg-[#FFF7ED] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#C2410C] ring-1 ring-[#FED7AA]">📘 Pick one</span>}
      <h3 className="relative mt-4 text-2xl font-black">{title}</h3>
      <p className={`relative mt-1 ${highlight ? "text-white/85" : "text-[#6B7280]"}`}>{text}</p>
      <div className="relative mt-6 flex items-end gap-3 flex-wrap">
        {price.from && <span className={`pb-2 text-lg font-black ${highlight ? "text-white/85" : "text-[#6B7280]"}`}>From</span>}
        <span className="text-5xl font-black tracking-tight">{rupees(price.price)}</span>
        {price.listPrice > price.price && <span className={`pb-1 text-xl font-bold line-through ${highlight ? "text-white/60" : "text-[#9CA3AF]"}`}>{rupees(price.listPrice)}</span>}
        {price.offPercent > 0 && <span className="mb-1 rounded-full bg-[#22C55E] px-3 py-1 text-sm font-black text-white shadow-sm">{price.from ? "Up to " : ""}{price.offPercent}% OFF</span>}
        <span className={`w-full text-sm font-bold ${highlight ? "text-white/85" : "text-[#6B7280]"}`}>for {months} months of full access</span>
        {priceNote && <span className={`w-full rounded-2xl px-4 py-2.5 text-sm ${highlight ? "bg-white/10 text-white/90" : "bg-[#F8F6FE] text-[#4B5563]"}`}>{priceNote}</span>}
      </div>
      <ul className={`relative mt-6 mb-8 space-y-3 border-t pt-6 ${highlight ? "border-white/15" : "border-[#F0ECFA]"}`}>
        {features.map((t) => (
          <li key={t} className="flex items-center gap-3 font-semibold">
            <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-black ${highlight ? "bg-white text-[#7C3AED]" : "bg-[#DCFCE7] text-[#15803D]"}`}>✓</span>
            {t}
          </li>
        ))}
      </ul>
      <Link
        href={href}
        className={`ck-btn relative mt-auto w-full text-lg ${
          highlight ? "bg-white text-[#5B21B6] shadow-[0_4px_0_#C4B5FD] hover:bg-[#FAF5FF]" : "bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-white shadow-[0_4px_0_#9A3412,0_12px_28px_-10px_rgba(234,88,12,0.55)]"
        }`}
      >
        {cta}
      </Link>
    </div>
  );
}
