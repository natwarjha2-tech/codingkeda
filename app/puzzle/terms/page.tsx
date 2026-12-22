import type { Metadata } from "next";
import Link from "next/link";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { CONTEST_DATES, PUZZLE_CONTEST } from "@/app/lib/puzzle/config";
import { PuzzleTermsList } from "../PuzzleTerms";

export const metadata: Metadata = {
  title: "Puzzle Competition Rules (Terms & Conditions) | CodingKida",
  description: "Rules of the free CodingKida puzzle competition, a fair skill-based competition: who can take part, how ranks are decided, rewards for the top 10 ranks and how your data is used.",
  alternates: { canonical: "/puzzle/terms" },
};

/** Terms & Conditions of the puzzle competition (linked from /puzzle; the same text is shown before Level 1). */
export default function PuzzleTermsPage() {
  const prize = PUZZLE_CONTEST.prize.toLowerCase();
  return (
    <KidsPage>
      <PageHeader badge="📜 Competition rules" title={<>Puzzle competition <span className="text-[#7C3AED]">Terms &amp; Conditions</span></>}
        text={<>Free, fair skill competition · 1st rank is rewarded with a {prize} · Ranks 2–{PUZZLE_CONTEST.rewardedRanks} also rewarded · Results on {CONTEST_DATES.announce}*</>} />
      <section className="px-5 py-12">
        <div className="mx-auto max-w-3xl space-y-5 rounded-[28px] border-2 border-[#DDD6FE] bg-white p-6 text-[#374151] md:p-10">
          <PuzzleTermsList />
          <p className="text-sm text-[#6B7280]">* If at least {PUZZLE_CONTEST.minParticipants.toLocaleString("en-IN")} students have taken part by {CONTEST_DATES.close} (see section 9).</p>
          <div className="pt-4 text-center">
            <Link href="/puzzle" className="inline-block rounded-2xl bg-[#7C3AED] px-6 py-3 font-black text-white shadow-[0_5px_0_#5B21B6]">← Back to the puzzle</Link>
          </div>
        </div>
      </section>
    </KidsPage>
  );
}
