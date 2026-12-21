import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { apiSuccess, apiError } from "@/app/lib/response";
import { sendEmail, sendEmailChecked } from "@/app/lib/mail";
import { createRateLimiter } from "@/app/lib/rate-limit";
import { logger } from "@/app/lib/logger";

/**
 * POST /api/live-class-demo
 *
 * Public endpoint (no auth required). A visitor registers interest in the
 * free Sunday demo class shown on /live-classes.
 *
 * Body: { name, email, phone?, subject? }
 *
 * On success:
 *   - Saves a row to LiveClassDemoRegistration.
 *   - Emails the team (SCHOOL_LEADS_EMAIL or SUPPORT_EMAIL).
 *   - Sends a confirmation email to the registrant (best-effort).
 */

const limiter = createRateLimiter({ windowMs: 60 * 60 * 1000, max: 5 }); // 5 per hour per IP

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_RE = /^\+?[0-9 ()\-]{7,20}$/;
const TEAM_EMAIL =
  process.env.SCHOOL_LEADS_EMAIL ||
  process.env.SUPPORT_EMAIL ||
  "codingkidaiscooking@gmail.com";

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!)
  );

export async function POST(req: NextRequest) {
  try {
    // Rate limit by IP.
    const ip =
      (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    if (!limiter.check(`demo-reg:${ip}`)) {
      return apiError(429, "Too many requests. Please try again later.");
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== "object") return apiError(400, "Invalid request.");

    // Honeypot — real users never fill this hidden field.
    if (body.website) return apiSuccess({ registered: true });

    const name = String(body.name || "").trim().slice(0, 100);
    const email = String(body.email || "").trim().toLowerCase().slice(0, 150);
    const phone = String(body.phone || "").trim().slice(0, 20);
    const subject = String(body.subject || "").trim().slice(0, 50);

    const errors: string[] = [];
    if (name.length < 2) errors.push("your name");
    if (!EMAIL_RE.test(email)) errors.push("a valid email address");
    if (phone && !PHONE_RE.test(phone)) errors.push("a valid phone number");
    if (errors.length) return apiError(400, `Please provide ${errors.join(" and ")}.`);

    // Save registration (duplicates allowed — same person may register twice from
    // different devices, which is fine).
    await prisma.liveClassDemoRegistration.create({
      data: { name, email, phone, subject },
    });

    // Notify the team.
    const rows: [string, string][] = [
      ["Name", name],
      ["Email", email],
      ...(phone ? [["Phone", phone] as [string, string]] : []),
      ...(subject ? [["Subject interest", subject] as [string, string]] : []),
      ["Registered at", new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) + " IST"],
    ];
    const teamHtml = `
      <h2 style="font-family:sans-serif;color:#6D28D9">New Live Class Demo Registration</h2>
      <table cellpadding="8" style="border-collapse:collapse;font-family:sans-serif;font-size:14px">
        ${rows.map(([k, v]) => `<tr>
          <td style="font-weight:bold;border:1px solid #ddd;padding:8px 12px">${esc(k)}</td>
          <td style="border:1px solid #ddd;padding:8px 12px">${esc(v)}</td>
        </tr>`).join("")}
      </table>
      <p style="font-family:sans-serif;color:#6B7280;font-size:12px;margin-top:16px">
        From: /live-classes demo registration form
      </p>`;

    const sent = await sendEmailChecked(
      TEAM_EMAIL,
      `New demo registration: ${name.replace(/[\r\n]/g, " ")}`,
      teamHtml
    );
    if (!sent) {
      logger.error("live-class-demo", "team_email_failed", { domain: email.split("@")[1] || "" });
      // Still return success to the user — registration was saved.
    }

    // Confirmation to the registrant (best-effort — never block on this).
    const confirmHtml = `
      <div style="font-family:sans-serif;max-width:560px;margin:0 auto">
        <h2 style="color:#6D28D9">Your free seat is booked! 🎉</h2>
        <p>Hi <b>${esc(name)}</b>,</p>
        <p>Thank you for booking a seat in the <b>CodingKida Free Live Demo Class</b>.</p>
        <table cellpadding="6" style="border-collapse:collapse;font-size:14px;margin:16px 0">
          <tr>
            <td style="font-weight:bold;padding-right:16px">📅 When</td>
            <td>Every Sunday from 3rd January, 6:00 PM – 7:00 PM IST</td>
          </tr>
          <tr>
            <td style="font-weight:bold;padding-right:16px">🧑‍🏫 Teacher</td>
            <td>Priya Som</td>
          </tr>
          <tr>
            <td style="font-weight:bold;padding-right:16px">📚 Subjects</td>
            <td>C Programming &amp; DSA</td>
          </tr>
        </table>
        <p>Our team will share the joining link before the class. If you have any questions, reply to this email.</p>
        <p style="margin-top:24px">— Team CodingKida</p>
        <p style="font-size:12px;color:#9CA3AF">
          <em>Beyond Coding. Into Intelligence.</em>
        </p>
      </div>`;

    sendEmail(email, "Your free seat is booked: CodingKida Live Demo Class", confirmHtml).catch(() => {});

    logger.info("live-class-demo", "registered", { subject });
    return apiSuccess({ registered: true }, 201);
  } catch (err) {
    logger.error("live-class-demo", "unhandled_error", {
      error: err instanceof Error ? err.message : "Unknown",
    });
    return apiError(500, "Internal server error.");
  }
}
