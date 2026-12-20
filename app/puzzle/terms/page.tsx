import type { Metadata } from "next";
import Link from "next/link";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { CONTEST_DATES, PUZZLE_CONTEST } from "@/app/lib/puzzle/contest";
import { LEGAL } from "@/app/lib/legal";

export const metadata: Metadata = {
  title: "Puzzle Competition Rules (Terms & Conditions) | CodingKida",
  description: "Rules of the free CodingKida laptop puzzle competition: who can take part, how the winner is decided, the prize and how your data is used.",
  alternates: { canonical: "/puzzle/terms" },
};

const SUPPORT = LEGAL.supportEmail;

/** Terms & Conditions of the laptop puzzle competition (linked from /puzzle). */
export default function PuzzleTermsPage() {
  const d = CONTEST_DATES;
  const prize = PUZZLE_CONTEST.prize.toLowerCase();
  const sections: [string, React.ReactNode][] = [
    ["1. Organiser", <>The competition is run by <b>{LEGAL.companyName}</b> (&quot;CodingKida&quot;, &quot;we&quot;, &quot;us&quot;), CIN {LEGAL.cin}, registered office: {LEGAL.address}. Questions: <a className="font-bold text-[#6D28D9] underline" href={`mailto:${SUPPORT}`}>{SUPPORT}</a> or {LEGAL.phone}. Grievance Officer: {LEGAL.grievanceOfficer}, {LEGAL.grievanceOfficerTitle}.</>],
    ["2. Free to enter", <>Taking part is completely free. No payment, purchase or course is needed to enter or to win.</>],
    ["3. Who can take part", <>Students in classes 1 to 10 living in India. Students under 18 take part with the permission of a parent or guardian, which is given when the student registers on CodingKida. Families of CodingKida staff cannot win.</>],
    ["4. Competition dates", <>Entries are accepted from <b>{d.start}</b> until <b>{d.close}</b> (11:59 pm IST). The winner is announced on <b>{d.announce}</b>.</>],
    ["5. How to take part", <>Open the competition page (for example by scanning our QR code), press Start and answer {PUZZLE_CONTEST.questionCount} puzzles. Each player gets a random set of puzzles of a similar level. To submit, the student must register for free (or log in). <b>One entry per student:</b> only the first submitted entry of each account counts. Using more than one account for the same student leads to disqualification.</>],
    ["6. How the 1st rank is decided", <>
      <ol className="ml-5 list-decimal space-y-1">
        <li>The most correct answers.</li>
        <li>If tied: the <b>least time taken</b>, measured by our server in milliseconds — from the moment the puzzles are given to the moment Submit is pressed. Time spent registering or logging in is not counted.</li>
        <li>If still exactly tied: the tied students get <b>one more challenge</b> from CodingKida. Details are sent to their parent or guardian. The best result in that challenge wins.</li>
      </ol>
      <p className="mt-2">The student ranked 1st under these rules is the winner. The ranking depends only on the student&apos;s own answers and time.</p>
    </>],
    ["7. The award", <>One (1) {prize} is awarded to the student ranked 1st. The brand and model are chosen by CodingKida. The award cannot be exchanged for cash and cannot be transferred.</>],
    ["8. Tax", <>Prizes are subject to Indian income-tax rules on winnings (tax deducted at source). <b>CodingKida will pay this tax itself</b> — the winner&apos;s family pays nothing to receive the prize. The winner&apos;s parent or guardian may be asked for their PAN and ID proof, which the law requires for the tax filing.</>],
    ["9. Announcement and claiming the prize", <>We will announce the winner on {d.announce} on this website and contact the winner&apos;s parent or guardian on the phone number and email given at registration. They must reply within 7 days and confirm the student&apos;s details with ID proof. If we cannot reach them or the details don&apos;t match, the prize goes to the next student in the ranking.</>],
    ["10. Fair play", <>Any cheating — using several accounts, automated tools or someone else answering — leads to disqualification. We may check entries before announcing the winner. Our decision under these rules is final.</>],
    ["11. Your data", <>We use the details given at registration (student name, class, parent or guardian name and phone number) only to run this competition and to contact the winner. We never sell them. With the parent&apos;s permission we may publish the winner&apos;s first name and class. Read our <Link className="font-bold text-[#6D28D9] underline" href="/privacy">Privacy Policy</Link> for how long we keep data and how to delete it.</>],
    ["12. Changes", <>If something outside our control makes it necessary, we may change the dates or rules, or cancel the competition. Any change will be published on this page before it applies.</>],
    ["13. Law", <>These rules are governed by the laws of India. Courts at {LEGAL.jurisdiction} have jurisdiction.</>],
  ];

  return (
    <KidsPage>
      <PageHeader badge="📜 Competition rules" title={<>Puzzle competition <span className="text-[#7C3AED]">Terms &amp; Conditions</span></>} text={<>Free competition · Win a {prize} · Winner announced on {d.announce}</>} />
      <section className="px-5 py-12">
        <div className="mx-auto max-w-3xl space-y-5 rounded-[28px] border-2 border-[#DDD6FE] bg-white p-6 text-[#374151] md:p-10">
          {sections.map(([h, body]) => (
            <div key={h}>
              <h2 className="text-xl font-black text-[#1E1B4B]">{h}</h2>
              <div className="mt-1 leading-relaxed">{body}</div>
            </div>
          ))}
          <div className="pt-4 text-center">
            <Link href="/puzzle" className="inline-block rounded-2xl bg-[#7C3AED] px-6 py-3 font-black text-white shadow-[0_5px_0_#5B21B6]">← Back to the puzzle</Link>
          </div>
        </div>
      </section>
    </KidsPage>
  );
}
