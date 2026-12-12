/**
 * Proof of consent (DPDP Act): who agreed to what, and when.
 *
 * Writes one row to ConsentEvent each time a student accepts the Terms and Privacy Policy,
 * a parent confirms consent, or consent is withdrawn. Rows are only ever added.
 *
 * Recording never blocks the action it records: if the write fails (for example the table
 * is not created yet) the error is logged and the sign-up or verification still succeeds.
 */
import { prisma } from "@/app/lib/prisma";
import { logger } from "@/app/lib/logger";
import { LEGAL } from "@/app/lib/legal";

export type ConsentEventType = "terms_accepted" | "parent_consent_given" | "parent_consent_withdrawn";

export async function recordConsent(input: {
  userId: string;
  type: ConsentEventType;
  /** "signup" | "parent_email" | "app" | "web" ... where it happened */
  channel: string;
  parentEmail?: string | null;
}): Promise<void> {
  try {
    await prisma.consentEvent.create({
      data: {
        userId: input.userId,
        type: input.type,
        // The version of the Terms and Privacy Policy in force (their effective date).
        docVersion: `terms ${LEGAL.termsEffective}; privacy ${LEGAL.privacyEffective}`,
        channel: input.channel,
        parentEmail: input.parentEmail ? input.parentEmail.toLowerCase() : null,
      },
    });
  } catch (err) {
    logger.error("consent-record", "write_failed", {
      type: input.type,
      error: err instanceof Error ? err.message : "Unknown",
    });
  }
}
