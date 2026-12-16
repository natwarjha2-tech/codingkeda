/**
 * Parent controls: a parent or guardian can switch CHAT off (or on again) for their child.
 * "Chat" = lesson chat and live-class chat, where students can see each other's messages.
 * Codo AI help, lessons and live classes themselves keep working.
 *
 *  1. The parent enters the child's CodingKida email on /parent/controls.
 *  2. We email a link, valid for 30 minutes, to the PARENT email on file. The page always answers
 *     the same way, so it can't be used to find out which emails exist.
 *  3. Opening the link shows the current setting and lets the parent change it.
 *
 * The link is a signed token with its own secret derived from JWT_SECRET (never usable as a login).
 * The setting is stored in ParentConsent.chatDisabled.
 */
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { sendEmailChecked } from "@/app/lib/mail";
import { isValidEmail } from "@/app/lib/validation";
import { publicName } from "@/app/lib/name";
import { LEGAL } from "@/app/lib/legal";
import type { JwtPayload } from "@/app/lib/auth";
import { getParentReportConsent, setParentReportConsent } from "@/app/services/weekly-report.service";
import { readReportUnsubscribeToken } from "@/app/lib/report-unsubscribe";

const PURPOSE = "parent-controls";
const LINK_TTL = "30m";

const norm = (v?: string | null) => String(v ?? "").trim().toLowerCase();
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
const isStudentRole = (role?: string) => role !== "admin" && role !== "super-admin";

function tokenSecret(): string {
  return crypto.createHmac("sha256", process.env.JWT_SECRET || "").update(`${PURPOSE}-v1`).digest("hex");
}

interface ControlsClaim {
  purpose: string;
  userId: string;
  parentEmail: string;
}

export class ParentControlsError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Emails the controls link to the parent email on file. Always resolves (no email probing). */
export async function requestControlsLink(studentEmail: string): Promise<void> {
  try {
    const email = norm(studentEmail);
    if (!isValidEmail(email)) return;
    const user = await prisma.user.findUnique({ where: { email }, select: { id: true, name: true, role: true } });
    if (!user || !isStudentRole(user.role)) return;
    const student = await prisma.student.findUnique({ where: { userId: user.id }, select: { parentEmail: true } });
    const parentEmail = norm(student?.parentEmail);
    if (!parentEmail || !isValidEmail(parentEmail) || parentEmail === email) return;

    const claim: ControlsClaim = { purpose: PURPOSE, userId: user.id, parentEmail };
    const token = jwt.sign(claim, tokenSecret(), { algorithm: "HS256", expiresIn: LINK_TTL });
    const link = `${LEGAL.site}/parent/controls?token=${encodeURIComponent(token)}`;
    const child = esc(publicName(user.name));
    await sendEmailChecked(
      parentEmail,
      "CodingKida: parent controls for your child",
      `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
         <h2 style="color:#6c47ff;margin:0 0 12px">Parent controls for ${child}</h2>
         <p>Open the link below within 30 minutes to switch chat on or off for <b>${child}</b>.</p>
         <p><a href="${link}" style="display:inline-block;background:#6c47ff;color:#fff;padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:700">Open parent controls</a></p>
         <p style="color:#64748b;font-size:13px">If you did not ask for this, ignore this email. Nothing will change.</p>
       </div>`,
    );
    logger.info("parent-controls", "link_sent", { userId: user.id });
  } catch (err) {
    logger.error("parent-controls", "request_failed", { error: err instanceof Error ? err.message : "Unknown" });
  }
}

async function verify(token: string): Promise<ControlsClaim & { child: string }> {
  let claim: ControlsClaim;
  try {
    claim = jwt.verify(token, tokenSecret(), { algorithms: ["HS256"] }) as ControlsClaim;
  } catch {
    throw new ParentControlsError(400, "This link has expired or is not valid. Please ask for a new one.");
  }
  if (claim.purpose !== PURPOSE || !claim.userId || !claim.parentEmail) {
    throw new ParentControlsError(400, "This link has expired or is not valid. Please ask for a new one.");
  }
  const [user, student] = await Promise.all([
    prisma.user.findUnique({ where: { id: claim.userId }, select: { name: true } }),
    prisma.student.findUnique({ where: { userId: claim.userId }, select: { parentEmail: true } }),
  ]);
  if (!user || norm(student?.parentEmail) !== claim.parentEmail) {
    throw new ParentControlsError(400, "This link is no longer valid. Please ask for a new one.");
  }
  return { ...claim, child: publicName(user.name) };
}

export async function getControls(token: string): Promise<{ child: string; chatDisabled: boolean; reportsOn: boolean }> {
  const claim = await verify(token);
  const [row, reportsOn] = await Promise.all([
    prisma.parentConsent.findUnique({ where: { userId: claim.userId }, select: { chatDisabled: true } }),
    getParentReportConsent(claim.userId),
  ]);
  return { child: claim.child, chatDisabled: !!row?.chatDisabled, reportsOn };
}

/**
 * "Stop weekly reports" from the link in a weekly report email (also the one-click
 * List-Unsubscribe POST). The link can only switch the report OFF, on both
 * WhatsApp and email (one consent). It stops working once the parent email on the
 * account changes. Safe to repeat.
 */
export async function unsubscribeReports(token: string): Promise<{ child: string }> {
  const claim = readReportUnsubscribeToken(token);
  if (!claim) throw new ParentControlsError(400, "This link has expired or is not valid. Use the parent controls page instead.");
  const [user, student] = await Promise.all([
    prisma.user.findUnique({ where: { id: claim.userId }, select: { name: true } }),
    prisma.student.findUnique({ where: { userId: claim.userId }, select: { parentEmail: true } }),
  ]);
  if (!user || norm(student?.parentEmail) !== claim.parentEmail) {
    throw new ParentControlsError(400, "This link is no longer valid. Use the parent controls page instead.");
  }
  await setParentReportConsent(claim.userId, false, "email_unsubscribe");
  logger.success("parent-controls", "reports_unsubscribed", { userId: claim.userId });
  return { child: publicName(user.name) };
}

/** Parent switches the weekly progress report (WhatsApp and email) on or off. */
export async function setReports(token: string, on: boolean): Promise<{ child: string; reportsOn: boolean }> {
  const claim = await verify(token);
  await setParentReportConsent(claim.userId, on, "parent_controls");
  logger.success("parent-controls", on ? "reports_on" : "reports_off", { userId: claim.userId });
  return { child: claim.child, reportsOn: on };
}

export async function setChatDisabled(token: string, chatDisabled: boolean): Promise<{ child: string; chatDisabled: boolean }> {
  const claim = await verify(token);
  await prisma.parentConsent.upsert({
    where: { userId: claim.userId },
    create: { userId: claim.userId, chatDisabled },
    update: { chatDisabled },
  });
  chatCache.delete(claim.userId);
  logger.success("parent-controls", chatDisabled ? "chat_off" : "chat_on", { userId: claim.userId });
  return { child: claim.child, chatDisabled };
}

// ── Check used by the chat routes ───────────────────────────────────────────

const CACHE_MS = 30 * 1000;
const chatCache = new Map<string, { off: boolean; at: number }>();

/** 403 when a parent switched chat off for this student; null otherwise (and for staff). */
export async function chatOffByParent(user: JwtPayload | null | undefined): Promise<NextResponse | null> {
  if (!user || !isStudentRole(user.role)) return null;
  const hit = chatCache.get(user.userId);
  let off: boolean;
  if (hit && Date.now() - hit.at < CACHE_MS) {
    off = hit.off;
  } else {
    try {
      const row = await prisma.parentConsent.findUnique({ where: { userId: user.userId }, select: { chatDisabled: true } });
      off = !!row?.chatDisabled;
    } catch {
      off = false; // column not migrated yet: behave as before
    }
    chatCache.set(user.userId, { off, at: Date.now() });
  }
  if (!off) return null;
  return NextResponse.json(
    { success: false, code: "CHAT_OFF_BY_PARENT", message: "Your parent has turned chat off. You can still watch lessons and ask Codo." },
    { status: 403 },
  );
}
