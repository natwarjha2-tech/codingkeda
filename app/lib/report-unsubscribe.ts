/**
 * Signed "stop the weekly report" link that goes in every weekly report email.
 *
 * Stateless: the link carries a signed token (no table). The token is signed with
 * its own secret DERIVED from JWT_SECRET, so it can never be used as a login token
 * or as a parent-controls link, and it can do only one thing: switch the weekly
 * report off. It is valid for 60 days so an older email still works.
 *
 * Kept free of database code so both weekly-report.service (makes the link) and
 * parent-controls.service (acts on it) can use it without importing each other.
 */
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { LEGAL } from "@/app/lib/legal";

const PURPOSE = "weekly-report-unsubscribe";
const LINK_TTL = "60d";

export interface ReportUnsubscribeClaim {
  purpose: string;
  userId: string;
  parentEmail: string;
}

function tokenSecret(): string {
  return crypto.createHmac("sha256", process.env.JWT_SECRET || "").update(`${PURPOSE}-v1`).digest("hex");
}

/** `parentEmail` must already be lower-cased (it is compared with the email on file later). */
export function reportUnsubscribeToken(userId: string, parentEmail: string): string {
  const claim: ReportUnsubscribeClaim = { purpose: PURPOSE, userId, parentEmail };
  return jwt.sign(claim, tokenSecret(), { algorithm: "HS256", expiresIn: LINK_TTL });
}

/** Page the parent opens from the email (it shows a "Stop weekly reports" button). */
export function reportUnsubscribePageUrl(token: string): string {
  return `${LEGAL.site}/parent/report-unsubscribe?token=${encodeURIComponent(token)}`;
}

/** One-click unsubscribe endpoint (RFC 8058) used in the List-Unsubscribe header. POST only. */
export function reportUnsubscribeApiUrl(token: string): string {
  return `${LEGAL.site}/api/parent/report-unsubscribe?token=${encodeURIComponent(token)}`;
}

/** The claim, or null when the token is expired, forged or for something else. */
export function readReportUnsubscribeToken(token: string): ReportUnsubscribeClaim | null {
  try {
    const claim = jwt.verify(token, tokenSecret(), { algorithms: ["HS256"] }) as ReportUnsubscribeClaim;
    return claim.purpose === PURPOSE && claim.userId && claim.parentEmail ? claim : null;
  } catch {
    return null;
  }
}
