const PRODUCTION_URL = "https://www.codingkida.com";
const configured = (process.env.NEXT_PUBLIC_BASE_URL || "").trim();
// A production server must never publish a local address (emails, canonical URLs).
const isLocalAddress = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(configured);

/** Public site address, used for canonical URLs, the sitemap, share previews and email links. */
export const SITE_URL = (
  !configured || (process.env.NODE_ENV === "production" && isLocalAddress) ? PRODUCTION_URL : configured
).replace(/\/+$/, "");
export const SITE_NAME = "CodingKida";
export const SITE_TAGLINE = "Coding for school kids: videos, quizzes, real coding and medals";
