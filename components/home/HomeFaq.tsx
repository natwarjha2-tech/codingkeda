import { PLAN_PRICE, ACCESS_DAYS, rupees } from "@/app/lib/pricing";
import SectionHeading from "@/components/site/SectionHeading";

const months = Math.round(ACCESS_DAYS / 30);

const FAQS = [
  { q: "Which class is CodingKida for?", a: "For school students from Class 1 to Class 12. Beginners are welcome; no coding experience is needed." },
  { q: "Does my child need a laptop?", a: "No. Lessons, quizzes and coding work on the CodingKida phone app. The desktop app on a laptop or computer gives a bigger screen for coding." },
  { q: "How much does it cost?", a: `A plan costs ${rupees(PLAN_PRICE)} for ${months} months of full access. You pay once; there is no monthly bill.` },
  { q: "What are medals, coins and XP?", a: "Top quiz and coding scores win Gold, Silver or Bronze medals and coins. Coins can be used in CK Mall. XP is earned for every video, quiz and exercise, and every 100 XP is a new level." },
  { q: "Can children learn offline?", a: "Yes. Videos can be downloaded on the website, the phone app or the computer app and watched without internet." },
  { q: "Is there a certificate?", a: "Yes. Students get a certificate when they complete a course." },
];

/** Common questions, using native <details> so it works without JavaScript. */
export default function HomeFaq() {
  return (
    <section id="faq" className="ck-reveal px-5 py-16 md:py-24 bg-white">
      <div className="max-w-3xl mx-auto">
        <SectionHeading eyebrow="🙋 FAQ" title={<>Questions? <span className="ck-gradient-text">We&apos;ve got answers</span></>} />
        <div className="mt-12 space-y-3">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-[20px] bg-[#FCFBFF] px-6 py-5 ring-1 ring-[#ECE8F8] transition open:bg-white open:shadow-[0_18px_40px_-24px_rgba(76,29,149,0.4)] open:ring-[#DDD6FE]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-black text-[#1E1B4B]">
                {f.q}
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F1ECFE] text-xl text-[#6D28D9] transition-transform duration-300 group-open:rotate-45 group-open:bg-[#7C3AED] group-open:text-white">+</span>
              </summary>
              <p className="mt-3 pr-12 leading-relaxed text-[#4B5563]">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
