import Link from "next/link";
import { connection } from "next/server";
import { CONTEST_DATES, PUZZLE_CONTEST, showContestBanner } from "@/app/lib/puzzle/config";
import { currentContestState } from "@/app/lib/puzzle/participants";

/**
 * Home page banner for the puzzle competition (/puzzle): the 1st rank is rewarded with a laptop, ranks 2–10 also get a reward.
 *
 * Wording follows what Indian rules expect from an education site talking to children
 * (Consumer Protection Act 2019, CCPA misleading-ads guidelines 2022, ASCI code):
 *  - it is a competition decided on skill: "1st rank", "most correct answers in the least time";
 *  - "free to enter" is only said because nothing at all is paid;
 *  - the key condition and the rules link sit right next to the prize, in readable text;
 *  - no "win", "winner", "lucky", "draw", "jackpot", "guaranteed", no prize value and no pressure lines:
 *    it is a fair skill competition with rewards for the top ranks, never a lottery.
 * Shown while open, then until a week after the results date.
 */
/**
 * Slim strip at the very top of the home page (first thing a visitor sees, under the
 * fixed navbar). Same wording rules as the big banner below.
 */
export async function PuzzleContestStrip() {
  await connection();
  const state = await currentContestState();
  if (!showContestBanner(Date.now(), state)) return null;
  return (
    <div className="relative z-10 -mb-20 px-5 pt-[76px]">
      <Link href="/puzzle"
        className="mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-2xl border-2 border-[#F59E0B] bg-gradient-to-r from-[#1E1B4B] via-[#3B0764] to-[#1E1B4B] px-4 py-1.5 text-center text-[13px] font-bold text-white shadow-[0_4px_14px_rgba(245,158,11,0.35)] transition hover:brightness-110 sm:rounded-full sm:px-5 sm:py-2 md:text-base lg:flex-nowrap lg:whitespace-nowrap">
        <span><span aria-hidden>🏆 </span><span className="hidden sm:inline">Puzzle Competition: </span><b className="text-[#FDE68A]">1st Rank gets a {PUZZLE_CONTEST.prize} · Ranks 2–{PUZZLE_CONTEST.rewardedRanks} rewarded</b></span>
        <span className="hidden text-white/70 sm:inline">· Classes 1–10 · Free, fair skill competition</span>
        <span className="rounded-full bg-[#FBBF24] px-3 py-0.5 text-xs font-black text-[#78350F]">{state === "open" ? "Take part →" : state === "not_started" ? `Opens ${CONTEST_DATES.start}` : "See result date →"}</span>
      </Link>
    </div>
  );
}

export default async function PuzzleContestBanner() {
  await connection(); // dates are checked at request time
  const state = await currentContestState();
  if (!showContestBanner(Date.now(), state)) return null;
  const cta = state === "open" ? "Take part now →" : state === "not_started" ? `Opens ${CONTEST_DATES.start} →` : "See the competition →";

  return (
    <section aria-label="Puzzle competition" className="px-5 pb-10">
      <Link href="/puzzle"
        className="pc-banner group relative mx-auto block max-w-7xl overflow-hidden rounded-[28px] border-2 border-b-8 border-[#F59E0B] bg-gradient-to-r from-[#1E1B4B] via-[#3B0764] to-[#1E1B4B] p-6 text-white md:p-8">
        {/* gold glow + sparkles */}
        <span aria-hidden className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-[#FBBF24]/25 blur-3xl" />
        <span aria-hidden className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#A855F7]/30 blur-3xl" />
        <span aria-hidden className="pc-spark absolute left-[8%] top-5 text-xl">✨</span>
        <span aria-hidden className="pc-spark absolute right-[30%] bottom-5 text-lg [animation-delay:.8s]">⭐</span>

        <div className="relative grid items-center gap-6 md:grid-cols-[auto_1fr_auto]">
          {/* Trophy + laptop */}
          <div className="relative mx-auto flex h-32 w-32 items-center justify-center rounded-[28px] bg-gradient-to-br from-[#FDE68A] via-[#FBBF24] to-[#F59E0B] text-6xl shadow-[0_8px_0_#B45309] md:h-36 md:w-36" aria-hidden>
            💻
            <span className="absolute -bottom-3 -right-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-3xl shadow-lg">🏆</span>
          </div>

          <div className="text-center md:text-left">
            <span className="inline-block rounded-full bg-[#FBBF24] px-3 py-1 text-xs font-black uppercase tracking-wider text-[#78350F]">Puzzle Competition · Classes 1–10</span>
            <h2 className="mt-2 text-3xl font-black leading-tight md:text-4xl">
              1st Rank is rewarded with a <span className="bg-gradient-to-r from-[#FDE68A] to-[#FBBF24] bg-clip-text text-transparent">{PUZZLE_CONTEST.prize}</span>!
            </h2>
            <p className="mt-2 text-base text-white/85 md:text-lg">
              A fair skill competition: most correct answers in the least time takes the 1st rank. Ranks 2–{PUZZLE_CONTEST.rewardedRanks} also receive rewards.
            </p>
            <p className="mt-2 text-sm font-bold text-[#FDE68A]">
              📅 {CONTEST_DATES.start} – {CONTEST_DATES.close} · Free to enter · Rewards once {PUZZLE_CONTEST.minParticipants.toLocaleString("en-IN")} students take part
            </p>
          </div>

          <div className="flex flex-col items-center gap-2">
            <span className="pc-cta rounded-2xl border-b-[6px] border-[#B45309] bg-[#FBBF24] px-6 py-3.5 text-lg font-black text-[#78350F] transition group-hover:brightness-105">{cta}</span>
            <span className="text-xs text-white/75 underline">Rules &amp; Terms apply</span>
          </div>
        </div>
      </Link>
      <style>{`
@keyframes pcSpark{0%,100%{opacity:.35;transform:scale(.9)}50%{opacity:1;transform:scale(1.15)}}
@keyframes pcPulse{0%,100%{box-shadow:0 0 0 0 rgba(251,191,36,.0)}50%{box-shadow:0 0 0 8px rgba(251,191,36,.25)}}
.pc-spark{animation:pcSpark 2.4s ease-in-out infinite}
.pc-cta{animation:pcPulse 2.4s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.pc-spark,.pc-cta{animation:none}}
`}</style>
    </section>
  );
}
