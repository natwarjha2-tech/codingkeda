/**
 * A parent or guardian withdraws consent for their child (DPDP Act s.6(4): withdrawing
 * must be as easy as giving consent).
 *
 *  1. The parent enters the child's CodingKida email on /parent/withdraw-consent.
 *  2. We email a link, valid for 30 minutes, to the PARENT email on file (never to the page).
 *     The page always answers the same way, so it can't be used to find out which emails exist.
 *  3. Opening the link and pressing "Withdraw" ends consent: the child is blocked from lessons,
 *     Codo, chat, live classes and the code editor until a parent verifies again.
 *
 * Stateless: the link is a signed token, so this needs no new table or column.
 * The token is signed with a secret DERIVED from JWT_SECRET, so it can never be used as a login token.
 */
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { sendEmailChecked } from "@/app/lib/mail";
import { isValidEmail } from "@/app/lib/validation";
import { publicName } from "@/app/lib/name";
import { LEGAL } from "@/app/lib/legal";
import { forgetConsent } from "@/app/services/parent-consent.service";
import { recordConsent } from "@/app/services/consent-record.service";
import { setParentReportConsent } from "@/app/services/weekly-report.service";

const PURPOSE = "parent-withdraw";
const LINK_TTL = "30m";

const norm = (v?: string | null) => String(v ?? "").trim().toLowerCase();
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const isStudentRole = (role?: string) => role !== "admin" && role !== "super-admin";

function tokenSecret(): string {
  return crypto.createHmac("sha256", process.env.JWT_SECRET || "").update(`${PURPOSE}-v1`).digest("hex");
}

interface WithdrawClaim {
  purpose: string;
  userId: string;
  parentEmail: string;
}

export class WithdrawError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Sends the link to the parent email on file. Always resolves, so the caller can't probe emails. */
export async function requestWithdrawal(studentEmail: string): Promise<void> {
  try {
    const email = norm(studentEmail);
    if (!isValidEmail(email)) return;
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, role: true } });
    if (!user || !isStudentRole(user.role)) return;
    const student = await prisma.student.findUnique({ where: { userId: user.id }, select: { parentEmail: true } });
    const parentEmail = norm(student?.parentEmail);
    if (!parentEmail || !isValidEmail(parentEmail) || parentEmail === email) return;

    const claim: WithdrawClaim = { purpose: PURPOSE, userId: user.id, parentEmail };
    const token = jwt.sign(claim, tokenSecret(), { algorithm: "HS256", expiresIn: LINK_TTL });
    const link = `${LEGAL.site}/parent/withdraw-consent?token=${encodeURIComponent(token)}`;
    const child = esc(publicName(user.name));
    const html = `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
        <h2 style="color:#6c47ff;margin:0 0 12px">Withdraw consent for ${child}</h2>
        <p>Someone asked to withdraw the parent or guardian consent for <b>${child}</b> on CodingKida.</p>
        <p>If this was you, open the link below within 30 minutes and press <b>Withdraw consent</b>. ${child} will then
           not be able to use lessons, Codo AI help, chat, live classes or the code editor until a parent confirms again.</p>
        <p><a href="${link}" style="display:inline-block;background:#6c47ff;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">Withdraw consent</a></p>
        <p>To delete the account and the data as well, write to ${esc(LEGAL.privacyEmail)}.</p>
        <p style="color:#64748b;font-size:13px">If you did not ask for this, ignore this email. Nothing will change.</p>
      </div>`;
    await sendEmailChecked(parentEmail, "CodingKida: withdraw consent for your child", html);
    logger.info("parent-withdraw", "link_sent", { userId: user.id });
  } catch (err) {
    logger.error("parent-withdraw", "request_failed", { error: err instanceof Error ? err.message : "Unknown" });
  }
}

/** Checks the link and ends consent. Returns the child's public name for the confirmation page. */
export async function confirmWithdrawal(token: string): Promise<{ child: string }> {
  let claim: WithdrawClaim;
  try {
    claim = jwt.verify(token, tokenSecret(), { algorithms: ["HS256"] }) as WithdrawClaim;
  } catch {
    throw new WithdrawError(400, "This link has expired or is not valid. Please ask for a new one.");
  }
  if (claim.purpose !== PURPOSE || !claim.userId || !claim.parentEmail) {
    throw new WithdrawError(400, "This link has expired or is not valid. Please ask for a new one.");
  }

  const [user, student] = await Promise.all([
    prisma.user.findUnique({ where: { id: claim.userId }, select: { name: true } }),
    prisma.student.findUnique({ where: { userId: claim.userId }, select: { parentEmail: true } }),
  ]);
  // The parent email on file must still be the one the link was sent to.
  if (!user || norm(student?.parentEmail) !== claim.parentEmail) {
    throw new WithdrawError(400, "This link is no longer valid. Please ask for a new one.");
  }

  const now = new Date();
  await prisma.parentConsent.upsert({
    where: { userId: claim.userId },
    create: { userId: claim.userId, deadlineAt: now },
    update: { verifiedEmail: null, verifiedAt: null, codeHash: null, expiresAt: null, attempts: 0, deadlineAt: now },
  });
  forgetConsent(claim.userId);
  // Withdrawn consent stops everything, including the weekly WhatsApp report.
  await setParentReportConsent(claim.userId, false, "parent_withdraw").catch(() => {});
  await recordConsent({ userId: claim.userId, type: "parent_consent_withdrawn", channel: "parent_email", parentEmail: claim.parentEmail });
  logger.success("parent-withdraw", "consent_withdrawn", { userId: claim.userId });

  const child = publicName(user.name);
  await sendEmailChecked(
    claim.parentEmail,
    "CodingKida: consent withdrawn",
    `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
       <h2 style="color:#6c47ff;margin:0 0 12px">Consent withdrawn</h2>
       <p>You withdrew consent for <b>${esc(child)}</b>. ${esc(child)} can no longer use CodingKida learning features.</p>
       <p>To delete the account and its data, write to ${esc(LEGAL.privacyEmail)}. We reply within 30 days at the latest.</p>
     </div>`,
  ).catch(() => false);

  return { child };
}
