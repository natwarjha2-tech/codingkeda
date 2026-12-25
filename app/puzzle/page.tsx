import type { Metadata } from "next";
import { connection } from "next/server";
import KidsPage from "@/components/site/KidsPage";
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
      {/* The hero card inside PuzzleClient carries the visible headline; this keeps one h1 for SEO / screen readers. */}
      <h1 className="sr-only">Puzzle Competition for Classes 1–10: 1st Rank is rewarded with a {PUZZLE_CONTEST.prize}</h1>
      <section className="ck-mesh px-4 pb-14 pt-8 md:px-5 md:pb-20 md:pt-12">
        <PuzzleClient state={state} prize={PUZZLE_CONTEST.prize} count={PUZZLE_CONTEST.questionCount} dates={CONTEST_DATES}
          participants={participants} minParticipants={PUZZLE_CONTEST.minParticipants} rewardedRanks={PUZZLE_CONTEST.rewardedRanks} />
      </section>
    </KidsPage>
  );
}
