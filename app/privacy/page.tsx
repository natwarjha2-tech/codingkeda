import type { Metadata } from "next";
import Link from "next/link";
import LegalPage from "@/components/LegalPage";
import { LEGAL } from "@/app/lib/legal";

export const metadata: Metadata = {
  title: "Privacy Policy | CodingKida",
  description: "What personal data CodingKida collects from students and parents, why, and how to delete it.",
};

export default async function PrivacyPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const embed = (await searchParams).embed === "1";
  return (
    <LegalPage title="Privacy Policy" effective={LEGAL.privacyEffective} embed={embed}>
      <p>
        This policy explains how <b>{LEGAL.companyName}</b> (CodingKida, we, us) collects, uses, shares and protects personal data when
        you use the CodingKida website, mobile app and desktop app. CodingKida is a learning platform used by children, so we collect
        only what we need and we treat a child&apos;s data with extra care. We act in line with the Digital Personal Data Protection Act,
        2023, the Digital Personal Data Protection Rules, 2025, and the Information Technology Act, 2000 and its rules. For the
        purposes of these laws, {LEGAL.companyName} is the Data Fiduciary for your personal data.
      </p>
      <p>
        You can ask for this notice in English or in any language listed in the Eighth Schedule to the Constitution of India (for
        example Hindi). Write to {LEGAL.privacyEmail} and we will send it to you.
      </p>

      <h2>1. Children and parental consent</h2>
      <ul>
        <li>A child under 18 may use CodingKida only with the consent of a parent or legal guardian.</li>
        <li>By registering a child, the parent or guardian consents to the collection and use of the child&apos;s data as described here.</li>
        <li>
          We check this consent before the child starts learning. For a student under 18 (or whose age we don&apos;t know) we collect the
          date of birth and the parent or guardian&apos;s name, email and phone number, and we send a one-time code to the parent&apos;s
          email (and, where WhatsApp verification is available, to their WhatsApp). By sharing the code, the parent confirms they are the child&apos;s parent or legal guardian, that
          they are 18 or older, and that they agree to this policy. Until then, the child can&apos;t use lessons, Codo AI help, chat, live
          classes, quizzes or the code editor.
        </li>
        <li>We do not show targeted advertising to children, we do not track children for advertising, and we do not sell personal data.</li>
        <li>
          We record a child&apos;s learning activity only to run the course for them: progress, scores, learning time, badges and reports
          to their parent. Other students see a child only by first name and last initial (for example on leaderboards).
        </li>
        <li>A parent or guardian can ask to see, correct or delete their child&apos;s data, or withdraw consent, at any time (see section 8).</li>
        <li>
          A parent or guardian can switch off chat (lesson chat and live-class chat) for their child at any time on the{" "}
          <Link href="/parent/controls">parent controls page</Link>. Any student can report a chat message and choose a reason. Our
          team reviews every report within 24 hours, and serious reports (for example sexual content, threats, bullying or requests for
          personal details) are sent to our team straight away. For the review we keep a copy of the reported message, the reason and
          the names of the student who sent it and the students who reported it. The copy of the message is deleted after 90 days.
          A student can also hide another student&apos;s messages for themselves.
        </li>
      </ul>

      <h2>2. What we collect</h2>
      <table>
        <thead>
          <tr><th>Data</th><th>Why we collect it</th></tr>
        </thead>
        <tbody>
          <tr>
            <td>Name, email, password (stored only as a one-way hash), Google account link if you use Google sign-in, profile photo</td>
            <td>To create and secure the account and sign you in</td>
          </tr>
          <tr>
            <td>Phone number, school, birthday, gender (optional profile fields)</td>
            <td>To personalise learning and contact you about your course</td>
          </tr>
          <tr>
            <td>Parent or guardian name, email and phone or WhatsApp number</td>
            <td>To get and check the parent&apos;s consent (one-time codes), send progress reports and contact the family</td>
          </tr>
          <tr>
            <td>Learning activity: lessons completed, exercises, quizzes, test scores, active learning time, certificates</td>
            <td>To show progress, run the final test, issue certificates and send reports</td>
          </tr>
          <tr>
            <td>Code you write in the editor, questions you ask Codo (our AI helper), and messages you send in lesson chat and live-class chat</td>
            <td>To run your code, give learning help, let teachers answer doubts, and show your work back to you</td>
          </tr>
          <tr>
            <td>Device information: a device ID (on Android, the Android ID, which is not linked to advertising), device type (phone or computer), device name, platform, app version and last-used time. Push notification token</td>
            <td>To enforce the one-device-at-a-time rule, protect the account, and send notifications</td>
          </tr>
          <tr>
            <td>Payments and enrolments: course, amount, payment status and reference. We do not receive or store your card or UPI details</td>
            <td>To give you course access and keep accounting records</td>
          </tr>
          <tr>
            <td>Live-class recordings, including your name, voice, chat and any video you turn on</td>
            <td>To let enrolled students watch the class again</td>
          </tr>
          <tr>
            <td>Survey answers and support messages</td>
            <td>To improve our courses and help you</td>
          </tr>
          <tr>
            <td>Technical logs such as IP address and error reports</td>
            <td>To keep the service secure and fix problems</td>
          </tr>
        </tbody>
      </table>
      <p>
        The mobile app asks for permission only when you use a feature that needs it:
      </p>
      <ul>
        <li>
          <b>Camera and microphone</b>, only in a live class, so you can turn on your video and speak. They work only while you are in the
          class. If the class is being recorded, the recording includes your voice and any video you turn on (see the recordings row
          above). We do not use the camera or microphone anywhere else.
        </li>
        <li><b>Photos</b>, only when you choose a profile picture.</li>
        <li><b>Notifications</b>, to send class reminders and account alerts.</li>
      </ul>
      <p>
        You can turn any of these off in your phone settings. The feature that needs it will then stop working, and the rest of the app
        keeps working.
      </p>

      <h2>3. How we use data</h2>
      <ul>
        <li>To provide courses, live classes, tests and certificates.</li>
        <li>To show progress and send reports to the student and the parent or guardian.</li>
        <li>To process payments and prevent fraud and account sharing.</li>
        <li>To send service messages, such as login codes, new-device alerts, class reminders and account notices.</li>
        <li>
          To tell you about new courses and features in the app (for example a notification when a new course is added). You can turn
          off app notifications in your phone settings, and a parent can stop the weekly report (WhatsApp and email) at any time by
          replying STOP on WhatsApp, with the link in the report email, or on the <Link href="/parent/controls">parent controls page</Link>. We do not send marketing
          messages to children from other companies, and we never sell or rent contact details.
        </li>
        <li>To keep the platform safe and to improve it.</li>
      </ul>
      <p>
        <b>What other students can see.</b> Questions and messages you post in a lesson chat are visible to the other students
        enrolled in that course, and live-class chat is visible to everyone in that class. Other students see you only by first name
        and last initial (for example &quot;Rahul S.&quot;); teachers are shown by their name. Please do not post phone numbers,
        addresses, school names or passwords in chat.
      </p>

      <h2>4. Who we share data with</h2>
      <p>
        We do not sell personal data. We share it only with these service providers (Data Processors), who process it on our behalf and
        only for the purpose shown:
      </p>
      <table>
        <thead>
          <tr><th>Provider</th><th>What they do for us</th><th>Data they receive</th></tr>
        </thead>
        <tbody>
          <tr><td>Amazon Web Services</td><td>Servers and file storage (Mumbai, India), video delivery, live-class video (Amazon Chime: live audio and video run in Mumbai; meeting set-up and the recording of classes are processed in the United States, and recordings are then stored in Mumbai)</td><td>All account and learning data we store; live-class audio, video and chat</td></tr>
          <tr><td>Neon</td><td>Database hosting (servers in Singapore)</td><td>All account and learning data we store</td></tr>
          <tr><td>Google (Gemini AI)</td><td>Codo AI help, explanations and code feedback</td><td>The question, recent chat messages and code you send to Codo. We do not send your name, email or other contact details</td></tr>
          <tr><td>ElevenLabs and Google Cloud Text-to-Speech</td><td>Codo&apos;s voice</td><td>The text of Codo&apos;s answer</td></tr>
          <tr><td>Razorpay</td><td>Payments on our website and desktop app</td><td>Order amount, what was bought and the account email; you give your card or UPI details to Razorpay directly</td></tr>
          <tr><td>Meta (WhatsApp Business)</td><td>Parent verification codes and weekly reports</td><td>Parent phone number, the child&apos;s name and a weekly progress summary (only if the parent agreed to weekly reports)</td></tr>
          <tr><td>Google (Gmail)</td><td>Sending login codes, parent codes, account emails and weekly reports</td><td>Email address and the message (for weekly reports: the parent email, the child&apos;s first name and a weekly progress summary, only if the parent agreed to weekly reports)</td></tr>
          <tr><td>Zoho (Zoho Mail)</td><td>Our support mailbox, when you write to us</td><td>Your email and what you write</td></tr>
          <tr><td>Expo (push notifications)</td><td>Notifications on the mobile app</td><td>Device push token and the notification text</td></tr>
          <tr><td>Grafana Cloud</td><td>Service monitoring</td><td>Counts and statistics linked to an account number, never names, emails or phone numbers</td></tr>
          <tr><td>Google sign-in</td><td>Only if you choose &quot;Sign in with Google&quot;</td><td>Your Google name and email</td></tr>
        </tbody>
      </table>
      <p>
        We may also disclose data when the law or a court requires it, or to protect the safety of a child or the Platform. Our main
        database is stored in Singapore, live-class recordings are processed in the United States before being stored in Mumbai, and
        some other providers (such as Google, ElevenLabs and Meta) process data outside India. We only transfer data to countries the Government of India has not
        restricted.
      </p>
      <p>
        <b>If the company changes hands.</b> If CodingKida is merged with or bought by another company, personal data may pass to the
        new owner as part of the business. The new owner must keep using it only as this policy describes, and we will tell you before
        that happens.
      </p>

      <h2>5. How long we keep data</h2>
      <table>
        <thead>
          <tr><th>Data</th><th>How long we keep it</th></tr>
        </thead>
        <tbody>
          <tr><td>Account, profile and learning data</td><td>While the account is active</td></tr>
          <tr><td>A deleted account</td><td>30 days (in case you change your mind), then erased or anonymised (see section 8)</td></tr>
          <tr><td>Live-class recordings</td><td>Deleted {LEGAL.recordingRetention}</td></tr>
          <tr><td>One-time login and parent codes</td><td>10 minutes (they stop working after that)</td></tr>
          <tr><td>Free demo-class bookings</td><td>Up to 12 months, and erased if you delete your account</td></tr>
          <tr><td>Security and access logs</td><td>At least 1 year, as the law requires, then deleted</td></tr>
          <tr><td>Payment and invoice records</td><td>As long as tax and company law requires (usually 8 years), without your name once the account is deleted</td></tr>
          <tr><td>Anonymous statistics</td><td>May be kept, because they no longer identify anyone</td></tr>
        </tbody>
      </table>

      <h2>6. Security</h2>
      <p>
        Passwords are stored as hashes. Data is sent over encrypted connections. Access to student data is limited to staff who need it,
        and the number of devices on an account is limited. No system is perfectly secure. If a personal data breach happens, we will
        tell the affected users (and, for a child, the parent) without delay: what happened, what data was involved, what we are doing
        and what you can do. We will also report it to the Data Protection Board of India and to CERT-In as the law requires.
      </p>

      <h2>7. Cookies and similar storage</h2>
      <p>
        The website and apps store a sign-in token and basic settings on your device so you stay signed in and the app works. We do not use
        advertising cookies.
      </p>

      <h2>8. Your rights, and deleting your data</h2>
      <p>You or, for a child, the parent or guardian can:</p>
      <ul>
        <li>
          Ask to see the personal data we hold. A signed-in student can also download a copy at any time on the{" "}
          <Link href="/delete-account">account page</Link> (Download my data).
        </li>
        <li>Ask us to correct wrong data.</li>
        <li>Withdraw consent.</li>
        <li>
          Delete the account. In the app go to Profile, then Delete Account, or use the{" "}
          <Link href="/delete-account">delete account page</Link>. You confirm with a code sent to your email. After 30 days the account
          is permanently erased or anonymised: name, email, password, photo, phone, school, birthday, parent details, devices, push tokens,
          notifications, chat messages and saved code. Certificates stay on record under the name Deleted user, so that a certificate already given to a school
          or employer can still be checked as genuine. We keep payment and enrolment records because tax and company law
          require us to (usually for 8 years), linked only to the anonymised account and never to your name or email. We
          also keep anonymous learning statistics, which no longer identify anyone.
        </li>
        <li>
          Withdraw consent. This is as easy as giving it: a parent or guardian can use the{" "}
          <Link href="/parent/withdraw-consent">withdraw consent page</Link> (we email a link to the parent email on file; no login
          needed), or delete the account in the app (Profile, then Delete Account). Once consent is withdrawn the child can no longer
          use the learning features and we stop using the data, except what the law requires us to keep.
        </li>
        <li>Nominate another person to use these rights for you if you die or can&apos;t act yourself.</li>
        <li>Make a complaint to our grievance officer, and to the Data Protection Board of India if we do not resolve it.</li>
      </ul>
      <p>
        To use any of these rights, write to {LEGAL.privacyEmail}. We acknowledge requests within 24 hours and reply within 30 days at
        the latest. To protect the child, we may ask a parent to confirm with a code sent to the parent email or phone we have on file.
      </p>

      <h2>9. Changes to this policy</h2>
      <p>
        We may update this policy. We will post the new version with a new effective date and tell you in the app or by email about
        important changes.
      </p>

      <h2>10. Contact and grievance officer</h2>
      <p>
        {LEGAL.companyName}
        <br />
        {LEGAL.address}
        <br />
        Grievance Officer: {LEGAL.grievanceOfficer}, {LEGAL.grievanceOfficerTitle}
        <br />
        Email: {LEGAL.privacyEmail}
        <br />
        Phone: {LEGAL.phone}
      </p>
      <p>
        See also our <Link href="/terms">Terms and Conditions</Link>.
      </p>
    </LegalPage>
  );
}
