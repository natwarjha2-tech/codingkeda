# Google Play Console answers for CodingKida (Android, package `com.codingkida.app`)

You fill these forms in Play Console. The answers below come from the real code and the Privacy Policy
(https://www.codingkida.com/privacy). If the app changes, check each answer again. Wrong answers are a common
reason for rejection or later removal.

## 0. Do not submit before these are settled

1. **Payments.** The current app build still has the "Unlock Course" button that opens Razorpay on the website.
   Google does not allow that for digital courses. Either remove buying from the app, or finish Play Billing.
   Submitting with the button in place is likely to be rejected.
2. **Test account for reviewers** (section 6). Without one the reviewers cannot get past parent verification.
3. Run the database migrations first (deploy), so the app's server has the consent and chat-report tables.

## 1. App details

| Field | Answer |
|---|---|
| App name | CodingKida |
| Category | Education |
| Contact email | support@codingkida.com |
| Contact phone (optional) | +91 92205 88872 |
| Website | https://www.codingkida.com |
| Privacy policy URL | https://www.codingkida.com/privacy |
| Account deletion URL | https://www.codingkida.com/delete-account (the app also has Profile, then Delete Account) |
| Developer name / address | CodingKida Private Limited, B-128, First Floor, Sector-2, Noida, Gautam Buddha Nagar, Uttar Pradesh 201301 |

## 2. Target audience and content

- **Target age groups:** 5 and under: no. **6 to 8, 9 to 12, 13 to 15, 16 to 17, 18 and over**: yes.
- Because the audience includes children under 13, Google's **Families Policy** applies. It requires, among other things:
  no advertising, no advertising ID collected, only certified SDKs, accurate Data Safety answers, and a way for
  adults to be involved. The app has no ad or analytics SDKs.
- Answer "Does your app appeal to children?" with **yes**.
- Tick **"Designed for Families"** only after you have read its extra checklist in Play Console. It is optional.

## 3. Content rating (IARC questionnaire)

Answer these honestly. Expected result: a rating suitable for children, possibly with "Users interact".

| Question | Answer |
|---|---|
| Violence, sexual content, profanity, drugs, gambling | No |
| Users can communicate with each other (chat) | **Yes**: live-class chat and lesson chat |
| Users can share personal information with others | Chat is text and open to enrolled students; the app warns against sharing details |
| Shares the user's location | No |
| Digital purchases | Yes if Play Billing is added; otherwise No (see section 0) |
| Unmoderated user-generated content | Live chat has host moderation and message reporting; lesson chat has reporting |

## 4. Data Safety form

Every item below is **collected** unless marked. "Required" means the app cannot be used without it.

| Play data type | Collected? | Why | Optional? |
|---|---|---|---|
| Name | Yes | Account, certificates | Required |
| Email address | Yes | Account, sign-in codes | Required |
| User IDs | Yes | Account | Required |
| Phone number | Yes | Parent/guardian contact, optional student phone | Required for under-18 (parent) |
| Other info: date of birth, school, class, gender | Yes | Age check and parent consent, personalisation | DOB required |
| Photos | Yes (profile photo) | Profile picture | Optional |
| Audio (voice) | Yes | Live class; included in a class recording if recorded | Optional (only if the student speaks) |
| Video | Yes | Live class camera; included in a class recording | Optional |
| Messages (other in-app messages) | Yes | Lesson chat and live chat | Optional |
| App interactions / other user-generated content | Yes | Progress, quiz scores, code written, Codo questions | Required for learning features |
| Purchase history | Yes | Course access | Required for paid courses |
| Device or other IDs | Yes | Android ID (not advertising ID) for the one-device rule; push notification token | Required |
| Crash logs / diagnostics | Yes (server error logs) | Keep the service working | Required |
| Location, contacts, calendar, health, files | **No** | | |
| Advertising ID | **No** | | |

**Is data shared?** Google's definition excludes service providers who process data for you under your
instructions. Your processors are listed in the Privacy Policy section 4 (Amazon Web Services, Neon, Google Gemini,
ElevenLabs, Razorpay, Meta WhatsApp, Zoho, Expo, Grafana Cloud). Ask your lawyer to confirm that none counts as
"sharing" before you answer **No**. Do not tick "sold".

**Security practices**
- Data is encrypted in transit: **Yes** (HTTPS only).
- You can request that data is deleted: **Yes**. Give the deletion URL above.
- Committed to the Play Families Policy: **Yes**, if the audience includes children under 13.
- Independent security review: **No**.

## 5. Store listing text (truthful draft)

**Short description (80 characters):**
Learn coding with video lessons, live classes and an AI helper for school students.

**Full description:**
CodingKida helps school students learn to code step by step.

- Video lessons with quizzes and coding exercises
- Live classes with a real teacher
- Codo, an AI helper that answers questions about your lessons
- Progress, streaks, badges and certificates
- Reports for parents

For students under 18, a parent or guardian confirms consent before learning starts. Parents can withdraw consent at
any time at codingkida.com/parent/withdraw-consent. Data is handled as described in our Privacy Policy.

Do not add claims you cannot prove (student counts, ratings, "No. 1", awards).

## 6. App access for reviewers (required, because sign-in is needed)

Create a dedicated reviewer account and give Google its email and password under "App access". It must:
1. Be a normal student account with a parent email that you control, already verified (parent email code confirmed),
   so the reviewer is not blocked by parent verification.
2. Be enrolled in at least one course, so lessons and the chat can be seen, and have access to one class if possible.
3. Never be deleted or have its password changed while the review is open.

Add a short note: "Students under 18 need a verified parent; this account already has one."

## 7. Declarations to answer

| Declaration | Answer |
|---|---|
| Ads | No ads |
| Government app | No |
| Financial features | No |
| Health | No |
| News | No |
| Uses the camera / microphone | Yes, only for live classes (explained in the Privacy Policy) |
| COVID-19 | No |
| Data safety link to deletion | Yes (section 1) |

## 8. Before each release

- Raise the version in `app.json` (`expo.version`) and the Android version code.
- Check that `blockedPermissions` is in `app.json` and the built app does not ask for the overlay permission.
- Update this file if data collection changes.
