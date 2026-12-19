import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/app/lib/legal";
import { deviceSettings } from "@/app/services/student-device.service";

export const metadata: Metadata = {
  title: "Terms and Conditions | CodingKida",
  description: "The terms that apply when you use the CodingKida website, mobile app and desktop app.",
};

export default async function TermsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const embed = (await searchParams).embed === "1";
  // Same settings the sign-in code enforces, so the Terms always describe the real limit.
  const devices = deviceSettings();
  return (
    <LegalPage title="Terms and Conditions" effective={LEGAL.termsEffective} embed={embed}>
      <p>
        CodingKida (the Platform) is operated by <b>{LEGAL.companyName}</b>, CIN {LEGAL.cin}, registered office at {LEGAL.address}
        {" "}(we, us, our). By creating an account or using the CodingKida website, mobile app or desktop app, you agree to these
        Terms. If you are under 18, your parent or legal guardian must read and accept these Terms for you.
      </p>

      <h2>1. What we do</h2>
      <p>
        CodingKida is an education and educational technology company. We provide education, training, coaching, tutoring, skill
        development and academic support, online, offline or in hybrid form. We also build and run educational technology platforms,
        learning management systems, mobile and desktop applications, digital classrooms, assessment platforms and technology-enabled
        learning tools.
      </p>
      <p>Through the Platform we currently offer:</p>
      <ul>
        <li>Recorded video lessons, live classes, notes and study material</li>
        <li>Coding practice, exercises, quizzes and tests</li>
        <li>A final course test and a completion certificate</li>
        <li>AI-assisted learning help</li>
        <li>Progress reports, including weekly reports for parents or guardians</li>
      </ul>
      <p>
        We may add other services within our business, such as career counselling, corporate training, examinations, certifications
        and partnerships with schools and institutions. Extra terms may apply to them.
      </p>

      <h2>2. Eligibility and parental consent</h2>
      <ul>
        <li>
          A child under 18 may use the Platform only with the consent and supervision of a parent or legal guardian.
        </li>
        <li>
          By registering a child, the parent or guardian confirms that they are the child&apos;s parent or legal guardian, accepts these
          Terms for the child, and consents to our processing of the child&apos;s personal data as described in our{" "}
          <Link href="/privacy">Privacy Policy</Link>.
        </li>
        <li>The parent or guardian is responsible for the child&apos;s use of the Platform.</li>
        <li>
          <b>Parent verification.</b> We ask for your date of birth. If you are under 18 (or we don&apos;t know your age yet), you give
          your parent or guardian&apos;s email address and phone number, and they confirm with a one-time code. Until they confirm, you
          can&apos;t use lessons, Codo AI help, chat, live classes, quizzes or the code editor. By sharing the code, the parent or
          guardian confirms they are 18 or older and agrees to these Terms and the <Link href="/privacy">Privacy Policy</Link>.
        </li>
        <li>We may ask for proof of age or of parental consent, and may suspend an account if we cannot confirm it.</li>
      </ul>

      <h2>3. Your account</h2>
      <ul>
        <li>Give accurate information when you register and keep it up to date.</li>
        <li>Keep your password and login codes secret. You are responsible for activity on your account.</li>
        {devices.enabled && (
          <li>
            <b>Registered devices.</b>{" "}
            {devices.mode === "single"
              ? "An account can be signed in on one device at a time (a phone, tablet, computer or browser)."
              : `An account can be signed in on up to ${devices.maxMobile} phones or tablets, ${devices.maxDesktop} computers with the CodingKida desktop app and ${devices.maxWeb} web browsers at the same time.`}{" "}
            A device is registered the first time you sign in on it and stays registered after you log out. When all places are full,
            you can choose one of your registered devices to sign out and use the new one instead
            {devices.switchLimit > 0
              ? `, up to ${devices.switchLimit} times in ${devices.windowDays} days. After that, contact support to change a device.`
              : ". To change a registered device, contact support."}{" "}
            This protects your account and stops course access being shared.
          </li>
        )}
        <li>Do not share, sell, rent or transfer your account or course access.</li>
        <li>Tell us straight away if you think someone else has used your account.</li>
      </ul>

      <h2 id="refunds">4. Courses, fees and payments</h2>
      <ul>
        <li>Some content is free and some is paid. Prices, taxes and what each course includes are shown before you pay.</li>
        <li>Payments are processed by third-party payment providers. We do not store your card or UPI details.</li>
        <li>Access to a paid course starts when payment is confirmed and lasts for the period shown for that course.</li>
        <li>
          <b>Refunds:</b> You can ask for a full refund of a course within {LEGAL.refundWindowDays} days of paying, if{" "}
          {LEGAL.refundCondition}. Write to {LEGAL.supportEmail} with your order ID. Approved refunds go back to the original payment
          method within {LEGAL.refundProcessingDays} working days. Codo Sparks that have already been used, and courses accessed after
          the refund period, are not refundable. If a payment was taken twice or by mistake, we refund it in full.
        </li>
        <li>
          <b>The mobile app.</b> The CodingKida mobile app is for learning. You cannot buy a course, Codo Sparks or anything else
          inside it, and it does not take any payment. If your account already has access to a course, you can study that course in the
          app with the same login. Questions about a payment or a refund: write to {LEGAL.supportEmail}.
        </li>
        <li>
          Any purchase from CodingKida is an agreement between you and CodingKida only. Google (Google Play) and Apple (App Store) are not
          part of it and are not responsible for it, for refunds or for support. Please contact us for any help.
        </li>
        <li>Cancellation: you can stop using a course at any time. Access stays until the end of the period you paid for.</li>
        <li>We may change prices or course content. A change does not affect courses you have already paid for.</li>
      </ul>

      <h2>4A. Coins, rewards and leaderboards</h2>
      <ul>
        <li>
          You earn CodingKida coins, medals and badges by learning (for example finishing lessons, quizzes and coding problems) and through
          referrals. Coins cannot be bought.
        </li>
        <li>
          Coins have no cash value. They cannot be exchanged for money, sold, or moved to another account. You can use them only for the
          rewards we offer on the Platform, and we may change or end those rewards.
        </li>
        <li>
          Codo Sparks can be used only to ask Codo questions. They are separate from coins and cannot be exchanged for money.
        </li>
        <li>
          If coins, medals or sparks are given by mistake, or are gained by cheating, fake accounts or using your own referral code, we
          may remove them.
        </li>
        <li>
          Leaderboards and rankings show your display name, your rank and your score to other students. Coins, medals and sparks end
          when your account is deleted.
        </li>
      </ul>

      <h2>5. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>Copy, download (except with the app&apos;s own offline download), screen-record, share, resell or publish our videos, notes, tests, code exercises or other content.</li>
        <li>Share login details, or use bots, scrapers or automated tools on the Platform.</li>
        <li>Cheat in tests, including by getting another person or tool to answer for you or by getting questions in advance.</li>
        <li>Post anything unlawful, harmful, abusive, hateful or sexually explicit, or anything that infringes someone&apos;s rights.</li>
        <li>Harass, bully or contact other students or staff inappropriately.</li>
        <li>Use a profile photo that is unsuitable for children, or a photo of another person without their permission.</li>
        <li>Probe, overload, break or reverse-engineer the Platform, or bypass the device limit or any other security feature.</li>
        <li>Run code in the coding editor that attacks or abuses our servers or other people.</li>
      </ul>
      <p>We may remove content, limit features, or suspend or end your account if you break these rules.</p>
      <p>
        <b>Chat rules, reports and hiding.</b> Be kind in the lesson chat and in live classes. Never ask anyone for their phone number,
        address, photos or to meet, and never share your own. If a message upsets you or looks unsafe, use the three dots next to it to
        report it and choose a reason. Our team reviews every report within 24 hours; serious reports reach our team straight away. After
        a review we may warn a student or turn off their chat for some time. You can also hide another student&apos;s messages for
        yourself from the same menu; they are not told. If you think a decision about your chat was a mistake, write to us at{" "}
        {LEGAL.supportEmail}.
      </p>
      <p>
        <b>Our content is for your personal learning only.</b> All videos, notes and other course material belong to CodingKida and are
        protected by copyright. Paying for a course gives you a personal right to watch and use it inside the Platform during your access
        period; it does not give you ownership or any right to copy it. We watch for unusual activity such as opening or downloading many
        lessons in a short time. If you copy or share our content, we may suspend or end your account without a refund, ask websites and
        apps to remove the copied material, and take legal action.
      </p>

      <h2>6. Live classes and recordings</h2>
      <p>
        Live classes may be recorded and made available to enrolled students. By joining, you agree to appear in the recording through
        your name, voice, chat messages and any video you turn on. You can keep your camera off. Recordings are shown only to students
        enrolled in that course and are deleted {LEGAL.recordingRetention}. Do not show private information on your screen or camera.
        Parents should supervise younger children in live sessions.
      </p>

      <h2>7. AI-assisted features</h2>
      <p>
        The Platform includes AI features (Codo) that explain concepts and help with code. Your questions are processed by Google&apos;s
        Gemini AI service; we do not send your name with them. AI answers can be wrong or incomplete. They are a study aid, not a
        replacement for your teacher. Do not type personal details or passwords into the AI chat. If Codo gives an answer that is
        wrong, harmful or not suitable for children, please tell us through Help &amp; Support in the app or at {LEGAL.supportEmail}. We
        review every report and improve Codo.
      </p>
      <p>
        <b>AI-made animation videos.</b> Some of our animation videos are created with the help of AI. Because of this, some
        pictures, people, places or objects in them may not look exactly like the real thing. Please ignore such differences: these
        videos are made only to help you learn.
      </p>

      <h2>8. Tests, scores and certificates</h2>
      <ul>
        <li>We award a certificate to learners who meet the pass criteria shown for the course.</li>
        <li>We may withhold or cancel a certificate if we find cheating, misuse or an error in the result.</li>
        <li>A certificate shows that the learner completed our course. It is not a degree or a government-recognised qualification.</li>
      </ul>

      <h2>9. Learning activity and reports</h2>
      <p>
        We record learning activity such as lessons completed, exercises and quizzes attempted, scores and active learning time, to show
        progress and to send reports. Learning time counts only while the learner is actively using a learning screen or watching a
        video. If a parent or guardian agrees to receive reports, we send a weekly progress report to their email and to their
        WhatsApp number, each only once it has been verified with a code. They can stop it at any time by replying STOP on WhatsApp, with the
        &quot;Stop weekly reports&quot; link in the email, or on the{" "}
        <Link href="/parent/controls">parent controls page</Link>. Withdrawing consent also stops the reports.
      </p>

      <h2>10. Intellectual property</h2>
      <p>
        All content on the Platform, including videos, notes, code, tests, designs, logos, the CodingKida name and the software, belongs
        to CodingKida or its licensors and is protected by law. We give you a personal, limited, non-exclusive, non-transferable,
        revocable licence to use it for your own learning. Code you write in the editor stays yours. You allow us to store it so we can
        run it and show it back to you.
      </p>
      <p>
        <b>What you post.</b> Questions, answers and messages you post in lesson chat or live-class chat stay yours. You allow us to
        store them and show them to the teachers and students of that course or class, so that doubts can be answered. You are
        responsible for what you post, and we may remove anything that breaks these Terms.
      </p>

      <h2>10A. Messages we send you</h2>
      <p>
        By creating an account you agree that we may contact you, and for a child the parent or guardian, by email, WhatsApp, app
        notifications or phone about your account, login codes, payments, classes and progress reports. We may also send app
        notifications about new courses and features. You can turn off app notifications in your phone settings, and a parent can stop
        weekly reports at any time by replying STOP on WhatsApp, with the link in the report email, or on the{" "}
        <Link href="/parent/controls">parent controls page</Link>.
        Messages needed for security or the law (such as login codes or changes to these Terms) can&apos;t
        be turned off.
      </p>

      <h2>11. Privacy and children&apos;s data</h2>
      <p>
        Our <Link href="/privacy">Privacy Policy</Link> explains what personal data we collect, why, who we share it with, and how a
        parent or guardian can review, correct or delete a child&apos;s data. We do not sell personal data and we do not show targeted
        advertising to children.
      </p>

      <h2>12. Deleting your account</h2>
      <p>
        You can delete your account in the app (Profile, then Delete Account) or on the <Link href="/delete-account">delete account page</Link>.
        We send a confirmation code to your email. The account is then scheduled for deletion and kept for 30 days. If you sign in during
        those 30 days, the deletion is cancelled. After 30 days your personal information is erased or anonymised. We keep payment and
        enrolment records because tax and company law require them, certificates under the name &quot;Deleted user&quot; so they can
        still be checked as genuine, and anonymous learning statistics. A parent or guardian can withdraw consent at any time on the{" "}
        <Link href="/parent/withdraw-consent">withdraw consent page</Link>, switch chat off on the{" "}
        <Link href="/parent/controls">parent controls page</Link>, or ask us to delete their child&apos;s account by writing to{" "}
        {LEGAL.privacyEmail} from the parent email we have on file.
      </p>

      <h2>13. Availability and changes</h2>
      <p>
        We try to keep the Platform available but do not promise uninterrupted service. We may update, change, suspend or stop any
        feature or course, for example for maintenance or legal reasons. We will give reasonable notice of major changes where we can.
      </p>

      <h2>14. Suspension and termination</h2>
      <p>
        We may suspend or end your access if you break these Terms, misuse the Platform, give false information, or if the law requires
        it. You may stop using the Platform and delete your account at any time.
      </p>

      <h2>15. Disclaimers and limit of liability</h2>
      <p>
        The Platform and its content are provided as is and as available. We do not guarantee any exam result, grade, job, admission or
        income. Learning results depend on the learner&apos;s own effort. To the extent the law allows, we are not liable for indirect or
        consequential loss or for events outside our reasonable control, and our total liability for a claim about a paid course is
        limited to the amount you paid for that course. Nothing here limits liability that the law does not allow us to limit.
      </p>

      <h2>16. Third-party services</h2>
      <p>
        The Platform uses third-party services such as Razorpay (payments on our website and desktop app), Amazon Web Services (hosting, storage, video and live
        classes), Google (Gemini AI, sign-in, sending our emails), ElevenLabs (Codo&apos;s voice) and WhatsApp (parent messages). The full list is in our{" "}
        <Link href="/privacy">Privacy Policy</Link>. Their own terms and privacy policies also apply to those services.
      </p>

      <h2>16A. Your responsibility (indemnity)</h2>
      <p>
        If you break these Terms or the law while using the Platform, for example by copying and selling our videos or posting someone
        else&apos;s private information, and this causes a claim or loss for CodingKida, you agree to make good that loss, to the extent
        the law allows. For a child, this applies to the parent or guardian who accepted these Terms. This does not apply to loss we
        cause ourselves.
      </p>

      <h2>16B. General</h2>
      <ul>
        <li>If a court finds any part of these Terms invalid, the rest stays in force.</li>
        <li>If we don&apos;t enforce a right straight away, we have not given it up.</li>
        <li>You may not transfer your account or these Terms to someone else. We may transfer them to a company that takes over our business, and we will tell you if that happens.</li>
        <li>These Terms, together with the Privacy Policy and any course-specific terms shown before you pay, are the full agreement between you and us about the Platform.</li>
        <li>We are not responsible for delays or failures caused by events outside our reasonable control, such as power or internet outages, natural disasters or government action.</li>
      </ul>

      <h2>17. Changes to these Terms</h2>
      <p>
        We may update these Terms. We will post the new version with a new effective date and notify you in the app or by email about
        important changes. If you keep using the Platform after a change, you accept the updated Terms.
      </p>

      <h2>18. Governing law</h2>
      <p>
        These Terms are governed by the laws of India. Subject to your rights under consumer protection law, the courts at{" "}
        {LEGAL.jurisdiction} have exclusive jurisdiction. Please contact our grievance officer first so we can try to resolve the
        matter.
      </p>

      <h2>19. Grievance officer and contact</h2>
      <p>
        Grievance Officer: {LEGAL.grievanceOfficer}, {LEGAL.grievanceOfficerTitle}
        <br />
        {LEGAL.companyName}
        <br />
        Email: {LEGAL.supportEmail}
        <br />
        Phone: {LEGAL.phone}
        <br />
        Address: {LEGAL.address}
        <br />
        We acknowledge every complaint within 24 hours and resolve it within 15 days. Complaints about content that harms a child, or
        that shows a person without their consent, are acted on within 24 hours. For privacy requests, see section 8 of the{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
    </LegalPage>
  );
}
