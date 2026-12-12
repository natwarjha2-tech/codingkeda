# Personal data breach and cyber incident response

What CodingKida does when personal data may have leaked, been changed, lost or seen by
someone who shouldn't see it. Most users are children, so treat every case as serious.

Laws: DPDP Act 2023 s.8(6) + DPDP Rules 2025 Rule 7 (tell the Data Protection Board and
every affected person), CERT-In Directions of 28 April 2022 (report cyber incidents
within 6 hours, keep logs 180 days).

## Who

| Role | Person | Contact |
|---|---|---|
| Incident lead (decides, reports) | Prince Kumar | 8910535722, princechoudhary26102610@gmail.com |
| Technical lead (contains, investigates) | Prince Kumar | 8910535722, princechoudhary26102610@gmail.com |
| Backup if the lead can't be reached | Seema Kumari (Director) | +91 92205 88872, support@codingkida.com |
| Grievance officer (users, parents) | see `app/lib/legal.ts` | |
| Lawyer | [name/firm] | [phone] |

## Timeline (clock starts when anyone at CodingKida first learns of it)

| When | Do |
|---|---|
| At once | Write down the time you found it and what you saw. Tell the incident lead. |
| Within 1 hour | Contain: rotate the leaked secret/keys, revoke sessions, block the IP or account, take the affected feature offline. Do NOT delete logs or evidence. |
| Within 6 hours | Report to CERT-In (incident@cert-in.org.in, form on cert-in.org.in) if it is a reportable cyber incident (data breach/leak, unauthorised access, compromise of servers or apps, ransomware, etc.). |
| Without delay | Tell the Data Protection Board of India (intimation: what happened, nature, extent, time, likely impact). |
| Without delay | Tell every affected user (and, for a child, the parent) in plain language: what happened, what data, likely consequences, what we did, what they can do, who to contact. Email + in-app notice. |
| Within 72 hours | Send the Board the detailed report: facts, cause, people involved, steps taken to reduce harm, findings, steps to stop it happening again, and the notices sent to users. (The Board can allow more time on request.) |
| After | Fix the cause, add a test or alert, write a short post-mortem, keep all records. |

## Contain: quick actions

- **Leaked server secret** (`.env` value, DB password, JWT_SECRET, CRON_SECRET, AWS key, Razorpay key):
  change it at the provider, update `~/codingkeda/.env` on the server, `pm2 restart codingkeda`.
  Changing `JWT_SECRET` signs everyone out (intended).
- **Database exposed**: reset the Neon password / role, check Neon access logs, rotate `grafana_ro` too.
- **One account abused**: sign out its devices (admin panel), lock the account.
- **Bad deploy leaking data**: revert the commit and push (redeploys).

## Evidence to keep (never delete during an incident)

nginx access/error logs, `pm2 logs`, Neon logs, AWS CloudTrail, GitHub Actions logs,
screenshots, emails. Copy them somewhere safe before servers are changed.

## Log retention (needed for this to work)

Keep server access and security logs for at least 1 year (DPDP Rules) — in India
(CERT-In asks 180 days in Indian jurisdiction). See the Phase 2 list: nginx logrotate
on the server must be set to keep 365 days.

## Records

For every incident keep: date/time found, what happened, data and number of people
affected, actions with times, who was told and when (CERT-In, Board, users), and the fix.
