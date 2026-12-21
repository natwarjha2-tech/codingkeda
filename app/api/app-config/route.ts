import { apiSuccess } from "@/app/lib/response";

/**
 * Public app configuration endpoint.
 *
 * Returns runtime-configurable values that clients (e.g. the desktop app)
 * can fetch without authentication. This lets us change values like the
 * support WhatsApp number from Vercel environment variables without
 * shipping a new desktop build.
 *
 * GET /api/app-config
 * Response: { success: true, supportWhatsapp: "<digits>" }
 */

// Fallbacks used only if the env vars are not configured. WhatsApp must be in
// international format (country code + number, digits only, no + or spaces).
const DEFAULT_SUPPORT_WHATSAPP = "919999999999";
const DEFAULT_SUPPORT_EMAIL = "codingkidaiscooking@gmail.com";

export const dynamic = "force-dynamic";

export async function GET() {
  const supportWhatsapp = (process.env.SUPPORT_WHATSAPP || DEFAULT_SUPPORT_WHATSAPP)
    .replace(/[^0-9]/g, "");

  const supportEmail = (process.env.SUPPORT_EMAIL || DEFAULT_SUPPORT_EMAIL).trim();

  // Mobile app update prompt (version names like "1.0.1", the app.json "version").
  // Empty = no prompt. Below latest → "New version available" (Later / Update);
  // below min → "Update required" (only Update).
  const androidLatestVersion = (process.env.APP_ANDROID_LATEST_VERSION || "").trim();
  const androidMinVersion = (process.env.APP_ANDROID_MIN_VERSION || "").trim();

  return apiSuccess({ supportWhatsapp, supportEmail, androidLatestVersion, androidMinVersion });
}
