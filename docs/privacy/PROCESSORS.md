# Data Processors (who handles CodingKida users' personal data)

Under the DPDP Act s.8(2) CodingKida (the Data Fiduciary) may use a Data Processor only
under a valid contract. For each provider below: accept/sign their Data Processing
Addendum (DPA), keep a copy, and tick the box. Keep this list in step with the
"Who we share data with" table in `app/privacy/page.tsx`.

| Provider | Used for | Personal data | Where data is | DPA signed? |
|---|---|---|---|---|
| Amazon Web Services (EC2, S3, CloudFront, Chime) | Servers, files, video, live classes | All stored data; live-class audio/video/chat | EC2 + S3: ap-south-1 (Mumbai). Chime: media ap-south-1 (Mumbai); control plane us-east-1 (meeting/attendee data); recording capture pipeline us-east-1 (class audio/video), output stored in Mumbai S3. CloudFront: global edge | [ ] AWS GDPR/DPA addendum (accept in AWS Artifact) |
| Neon | Database | All stored data | ap-southeast-1 (Singapore) — outside India; consider Neon's India region | [ ] Neon DPA |
| Google (Gemini API) | Codo AI | Questions, chat history, code (no names since Dec 2026 change) | Google | [ ] Google Cloud / Gemini API data processing terms (paid tier) |
| Google Cloud Text-to-Speech | Codo voice | Answer text | Google | [ ] same as above |
| Google Sign-In | Optional login | Google name, email | Google | [ ] |
| ElevenLabs | Codo voice | Answer text | United States (default for normal accounts; confirm in their DPA) | [ ] ElevenLabs DPA |
| Razorpay | Payments | Amount, account email, order | India | [ ] Razorpay merchant agreement |
| Meta (WhatsApp Cloud API) | Parent OTP, weekly reports | Parent phone, child name, progress | Meta | [ ] WhatsApp Business terms + DPA |
| Google (Gmail, codingkidaiscooking@gmail.com via smtp.gmail.com) | Sends OTP, parent and account emails | Email, message | Google, outside India | [ ] Google terms; plan: move sending to a codingkida.com address |
| Zoho Mail (Zoho Corporation) | Support mailbox (support@ and admin@codingkida.com) | Email, message | India (zoho.in) | [ ] Zoho DPA |
| Expo (push) | Mobile notifications | Push token, message | US | [ ] |
| Grafana Cloud (stack humbleshelf385) | Monitoring | Pseudonymous stats (user ids, no contact data) | India — prod-ap-south-1 (AWS Mumbai) | [ ] Grafana DPA |
| GitHub | Code + deploy logs | Should contain none; never commit `.env` | US | [ ] |

Rules for every processor:
- Send only what the feature needs (e.g. no names to the AI).
- Only countries not restricted by the Government of India.
- Ask the provider to delete our data when we stop using them.
- Check yearly that the list is still right.
