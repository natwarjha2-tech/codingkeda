import type { Metadata } from "next";
import { connection } from "next/server";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { CONTEST_DATES, PUZZLE_CONTEST, contestState } from "@/app/lib/puzzle/contest";
import PuzzleClient from "./PuzzleClient";

export const metadata: Metadata = {
  title: "Puzzle Competition — 1st Rank Wins a Laptop | CodingKida",
  description: "Free puzzle competition for classes 1–10. Solve 5 brain puzzles: the most correct answers in the least time takes the 1st rank and is awarded a laptop.",
  alternates: { canonical: "/puzzle" },
};

/** Laptop competition puzzle — the page the QR code on pamphlets, visiting cards and banners opens. */
export default async function PuzzlePage() {
  await connection(); // open / not started / closed is decided at request time
  return (
    <KidsPage>
      <PageHeader
        badge="🏆 Puzzle Competition · Classes 1–10"
        title={<>1st Rank wins a <span className="text-[#7C3AED]">{PUZZLE_CONTEST.prize}!</span> 💻</>}
        text={<>Most correct answers in the least time takes the 1st rank. Result announced on <b>{CONTEST_DATES.announce}</b>.</>}
        tint="from-[#FEF3C7] via-[#FFFBF5] to-[#EDE9FE]"
      />
      <section className="px-5 py-10 md:py-14">
        <PuzzleClient state={contestState()} prize={PUZZLE_CONTEST.prize} count={PUZZLE_CONTEST.questionCount} dates={CONTEST_DATES} />
      </section>
    </KidsPage>
  );
}
