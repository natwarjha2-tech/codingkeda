import { PLAN_LIST_PRICE, PLAN_OFF_PERCENT, PLAN_PRICE, ACCESS_DAYS, COUPON_MAX_PERCENT, ZEN_SINGLE_TERMS, SUBJECT_TERMS, rupees } from "@/app/lib/pricing";
import SectionHeading from "@/components/site/SectionHeading";

const months = Math.round(ACCESS_DAYS / 30);

/**
 * What each plan really includes. ZenAlpha subjects (AI, Cyber Safety, Robotics, GreenTech)
 * have no live classes and no coding exercises, so they are not promised here.
 */
export const ZENALPHA_FEATURES = ["All 4 ZenAlpha subjects", "Video lessons, notes and quizzes", "Codo AI doubt helper", "Medals, coins, XP and certificate", "Phone app and computer app"];
/** One subject on its own: recorded lessons only, never live classes. */
export const SUBJECT_FEATURES = ["The full course (recorded lessons)", "Video lessons, notes and quizzes", "Codo AI doubt helper", "Medals, coins, XP and certificate", "Phone app and computer app"];

/** One simple price, read from the same numbers the server charges. */
export default function KidsPricing() {
  return (
    <section id="pricing" className="ck-reveal relative px-5 py-16 md:py-24">
      <div className="max-w-5xl mx-auto">
        <SectionHeading eyebrow="🎁 Pricing" title={<>One simple price, <span className="ck-gradient-text">no monthly bills</span></>} text={`Pay once, learn for ${months} months. It does not renew by itself.`} className="mb-12" />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-7 items-stretch">
          {/* ZenAlpha */}
          <div className="relative flex flex-col overflow-hidden rounded-[32px] bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] p-8 text-white shadow-[0_40px_80px_-35px_rgba(109,40,217,0.9)] ring-1 ring-white/10">
            <div aria-hidden className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full bg-[#F0ABFC]/25 blur-3xl" />
            <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-20 [filter:invert(1)]" />
            <span className="relative w-fit rounded-full bg-[#FFD84D] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#7C2D12] shadow">⭐ Best value</span>
            <h3 className="relative mt-4 text-2xl font-black">ZenAlpha plan ⚡</h3>
            <p className="relative mt-1 text-white/85">4 subjects in one plan: AI, Cyber Safety, Robotics and GreenTech.</p>
            <div className="relative"><PriceBlock light /></div>
            <div className="relative"><Features light items={ZENALPHA_FEATURES} /></div>
            <a href="/payment" data-codo="4 subjects in one plan, best value! ✨ Tap to get ZenAlpha." className="ck-btn relative mt-auto w-full bg-white text-lg text-[#5B21B6] shadow-[0_4px_0_#C4B5FD] hover:bg-[#FAF5FF]">
              Get ZenAlpha →
            </a>
          </div>

          {/* Single subject */}
          <div className="ck-card flex flex-col p-8">
            <span className="w-fit rounded-full bg-[#FFF7ED] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#C2410C] ring-1 ring-[#FED7AA]">📘 Pick one</span>
            <h3 className="mt-4 text-2xl font-black text-[#1E1B4B]">One subject</h3>
            <p className="mt-1 text-[#6B7280]">Pick any one course: C, DSA, AI, Cyber Safety, Robotics or Green Technology.</p>
            <div className="mt-6 flex items-end gap-3 flex-wrap">
              <span className="pb-2 text-lg font-black text-[#6B7280]">From</span>
              <span className="text-5xl font-black tracking-tight text-[#1E1B4B]">{rupees(ZEN_SINGLE_TERMS.price)}</span>
              <span className="pb-1 text-xl font-bold line-through text-[#9CA3AF]">{rupees(ZEN_SINGLE_TERMS.listPrice)}</span>
              <span className="mb-1 rounded-full bg-[#22C55E] px-3 py-1 text-sm font-black text-white shadow-sm">Up to {ZEN_SINGLE_TERMS.offPercent}% OFF</span>
              <span className="w-full text-sm font-bold text-[#6B7280]">for {months} months of full access</span>
              <span className="w-full rounded-2xl bg-[#F8F6FE] px-4 py-2.5 text-sm text-[#4B5563]">AI, Cyber Safety, Robotics, Green Technology: <b>{rupees(ZEN_SINGLE_TERMS.price)}</b> · C, DSA: <b>{rupees(SUBJECT_TERMS.price)}</b></span>
            </div>
            <Features items={SUBJECT_FEATURES} />
            <a href="#courses" className="ck-btn mt-auto w-full bg-gradient-to-br from-[#FB923C] to-[#EA580C] text-lg text-white shadow-[0_4px_0_#9A3412,0_12px_28px_-10px_rgba(234,88,12,0.55)]">
              Choose a course →
            </a>
          </div>
        </div>

        <p className="mt-8 text-center text-sm text-[#6B7280]">
          🎟️ Have a coupon from CK Mall? You can save up to {COUPON_MAX_PERCENT}% more at checkout · 🔒 Secure payment by Razorpay
        </p>
      </div>
    </section>
  );
}

function PriceBlock({ light = false }: { light?: boolean }) {
  return (
    <div className="mt-6 flex items-end gap-3 flex-wrap">
      <span className={`text-5xl font-black tracking-tight ${light ? "text-white" : "text-[#1E1B4B]"}`}>{rupees(PLAN_PRICE)}</span>
      <span className={`pb-1 text-xl font-bold line-through ${light ? "text-white/60" : "text-[#9CA3AF]"}`}>{rupees(PLAN_LIST_PRICE)}</span>
      <span className="mb-1 rounded-full bg-[#22C55E] px-3 py-1 text-sm font-black text-white shadow-sm">{PLAN_OFF_PERCENT}% OFF</span>
      <span className={`w-full text-sm font-bold ${light ? "text-white/85" : "text-[#6B7280]"}`}>for {months} months of full access</span>
    </div>
  );
}

function Features({ items, light = false }: { items: string[]; light?: boolean }) {
  return (
    <ul className={`mt-6 mb-8 space-y-3 border-t pt-6 ${light ? "border-white/15" : "border-[#F0ECFA]"}`}>
      {items.map((t) => (
        <li key={t} className={`flex items-center gap-3 font-semibold ${light ? "text-white" : "text-[#374151]"}`}>
          <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-xs font-black ${light ? "bg-white text-[#7C3AED]" : "bg-[#DCFCE7] text-[#15803D]"}`}>✓</span>
          {t}
        </li>
      ))}
    </ul>
  );
}
