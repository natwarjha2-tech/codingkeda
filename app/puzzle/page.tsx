import type { Metadata } from "next";
import { connection } from "next/server";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { CONTEST_DATES, PUZZLE_CONTEST, contestState } from "@/app/lib/puzzle/config";
import { getParticipantCount } from "@/app/lib/puzzle/participants";
import PuzzleClient from "./PuzzleClient";

export const metadata: Metadata = {
  title: "Puzzle Competition — 1st Rank Rewarded with a Laptop | CodingKida",
  description: "Free, fair skill-based puzzle competition for classes 1–10. Most correct answers in the least time takes the 1st rank, rewarded with a laptop. Ranks 2–10 are also rewarded.",
  alternates: { canonical: "/puzzle" },
};

/** Puzzle competition — the page the QR code on pamphlets, visiting cards and banners opens. */
export default async function PuzzlePage() {
  await connection(); // open / not started / closed and the participant count are decided at request time
  const participants = await getParticipantCount();
  const state = contestState(Date.now(), participants);
  return (
    <KidsPage>
      <PageHeader
        badge="🏆 Puzzle Competition · Classes 1–10"
        title={<>1st Rank is rewarded with a <span className="text-[#7C3AED]">{PUZZLE_CONTEST.prize}!</span> 💻</>}
        text={<>A fair skill competition: most correct answers in the least time takes the 1st rank. Ranks 2–{PUZZLE_CONTEST.rewardedRanks} are also rewarded.</>}
        tint="from-[#FEF3C7] via-[#FFFBF5] to-[#EDE9FE]"
      />
      <section className="px-5 py-10 md:py-14">
        <PuzzleClient state={state} prize={PUZZLE_CONTEST.prize} count={PUZZLE_CONTEST.questionCount} dates={CONTEST_DATES}
          participants={participants} minParticipants={PUZZLE_CONTEST.minParticipants} rewardedRanks={PUZZLE_CONTEST.rewardedRanks} />
      </section>
    </KidsPage>
  );
}
