import Link from "next/link";
import { CONTEST_DATES, PUZZLE_CONTEST } from "@/app/lib/puzzle/config";
import { LEGAL } from "@/app/lib/legal";

/**
 * The puzzle competition Terms & Conditions — one source for the /puzzle/terms page and the
 * "read and agree" screen students must pass before Level 1 (no "use client": works in both).
 *
 * Wording: this is a skill-based competition with rewards for the top ranks — never a lottery,
 * lucky draw or game of chance. Avoid "win", "winner", "lucky", "draw", "jackpot", "prize money".
 */
export const PUZZLE_TERMS_UPDATED = "22 December 2026";

const fmt = (n: number) => n.toLocaleString("en-IN");

export function puzzleTermsSections(): [string, React.ReactNode][] {
  const d = CONTEST_DATES;
  const c = PUZZLE_CONTEST;
  const prize = c.prize.toLowerCase();
  const min = fmt(c.minParticipants);
  const SUPPORT = LEGAL.supportEmail;
  return [
    ["1. Organiser", <>The competition is run by <b>{LEGAL.companyName}</b> (&quot;CodingKida&quot;, &quot;we&quot;, &quot;us&quot;), CIN {LEGAL.cin}, registered office: {LEGAL.address}. Questions: <a className="font-bold text-[#6D28D9] underline" href={`mailto:${SUPPORT}`}>{SUPPORT}</a> or {LEGAL.phone}. Grievance Officer: {LEGAL.grievanceOfficer}, {LEGAL.grievanceOfficerTitle}.</>],
    ["2. A fair, skill-based competition", <>This is a <b>competition of skill</b>, not a lottery, lucky draw or game of chance. Ranks depend only on each student&apos;s own correct answers and time, measured the same way for everyone. Rewards recognise the students with the best results.</>],
    ["3. Free to enter", <>Taking part is completely free. No payment, purchase or course is needed to take part or to receive a reward.</>],
    ["4. Who can take part", <>Students in classes 1 to 10 living in India. Students under 18 take part with the permission of a parent or guardian, which is given when the student registers on CodingKida. Families of CodingKida staff cannot receive a reward.</>],
    ["5. Competition dates", <>Entries are accepted from <b>{d.start}</b> until <b>{d.close}</b> (11:59 pm IST), subject to the minimum number of participants in section 9. If the minimum is reached by then, results are announced on <b>{d.announce}</b>.</>],
    ["6. How to take part", <>Open the competition page (for example by scanning our QR code) and read and accept these Terms &amp; Conditions. <b>Level 1</b> is {c.warmupCount} warm-up puzzles, the same for everyone, just for practice: they are not timed and do not count. Then press Start Level 2 and answer {c.questionCount} puzzles: <b>only Level 2 counts</b> for the rank. Each student gets a random set of Level 2 puzzles of a similar level. To submit, the student must register for free (or log in). <b>One entry per student:</b> only the first submitted entry of each account counts. Using more than one account for the same student leads to disqualification.</>],
    ["7. How ranks are decided", <>
      <ol className="ml-5 list-decimal space-y-1">
        <li>The most correct answers.</li>
        <li>If tied: the <b>least time taken</b>, measured by our server in milliseconds — from the moment the puzzles are given to the moment Submit is pressed. Time spent registering or logging in is not counted.</li>
        <li>If still exactly tied: the tied students get <b>one more challenge</b> from CodingKida. Details are sent to their parent or guardian. The best result in that challenge decides the rank.</li>
      </ol>
    </>],
    ["8. Rewards for the top ranks", <>
      <ul className="ml-5 list-disc space-y-1">
        <li><b>1st rank:</b> one (1) {prize}. The brand and model are chosen by CodingKida.</li>
        <li><b>2nd to {c.rewardedRanks}th rank:</b> each student also receives a reward. These rewards are revealed when the results are announced.</li>
      </ul>
      <p className="mt-2">Rewards cannot be exchanged for cash and cannot be transferred.</p>
    </>],
    ["9. Minimum number of participants", <>
      Rewards are given only when <b>at least {min} students</b> have taken part. A student has taken part when they have completed Level 1 and Level 2 and their Level 2 entry is submitted from a registered account. The current count is shown on the competition page.
      <ul className="ml-5 mt-2 list-disc space-y-1">
        <li>If {min} students have taken part by <b>{d.close}</b>, entries close then and results are announced on <b>{d.announce}</b>.</li>
        <li>If not, the competition <b>stays open</b> after that date until {min} students have taken part. Entries close on the day the count reaches {min}, and results are announced within 7 days after that on this website. Entries already submitted keep counting — nobody needs to take part again.</li>
      </ul>
    </>],
    ["10. Tax", <>Rewards may be subject to Indian income-tax rules (tax deducted at source). <b>CodingKida will pay this tax itself</b> — the student&apos;s family pays nothing to receive a reward. The parent or guardian may be asked for their PAN and ID proof, which the law requires for the tax filing.</>],
    ["11. Results and receiving a reward", <>We will publish the results on this website and contact the parent or guardian of each rewarded student on the phone number and email given at registration. They must reply within 7 days and confirm the student&apos;s details with ID proof. If we cannot reach them or the details don&apos;t match, the reward goes to the next student in the ranking.</>],
    ["12. Fair play", <>Any cheating — using several accounts, automated tools or someone else answering — leads to disqualification. We may check entries before publishing the results. Our decision under these rules is final.</>],
    ["13. Your data", <>We use the details given at registration (student name, class, parent or guardian name and phone number) only to run this competition and to contact rewarded students. We never sell them. With the parent&apos;s permission we may publish the first name and class of rewarded students. Read our <Link className="font-bold text-[#6D28D9] underline" href="/privacy">Privacy Policy</Link> for how long we keep data and how to delete it.</>],
    ["14. Changes", <>If something outside our control makes it necessary, we may change the dates or rules, or cancel the competition. Any change will be published on this page before it applies.</>],
    ["15. Law", <>These rules are governed by the laws of India. Courts at {LEGAL.jurisdiction} have jurisdiction.</>],
  ];
}

/** The sections as a list (headings + text). */
export function PuzzleTermsList() {
  return (
    <>
      {puzzleTermsSections().map(([h, body]) => (
        <div key={h}>
          <h2 className="text-xl font-black text-[#1E1B4B]">{h}</h2>
          <div className="mt-1 leading-relaxed">{body}</div>
        </div>
      ))}
      <p className="text-sm text-[#6B7280]">Last updated: {PUZZLE_TERMS_UPDATED}</p>
    </>
  );
}
