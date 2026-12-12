import { COURSE_KEY_LABELS, ZENALPHA_CARD } from "./questions";
import type { Recommendation, ResolvedCourse } from "./types";

/** Escapes text for HTML (user-controlled values must never reach the email raw). */
export const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

interface Item { title: string; line: string; href: string }

function itemsFor(rec: Recommendation, courses: ResolvedCourse[], baseUrl: string): { heading: string; items: Item[] } {
  if (rec.kind === "package") {
    return {
      heading: ZENALPHA_CARD.name,
      items: [{ title: ZENALPHA_CARD.name, line: ZENALPHA_CARD.subjects.join(" · "), href: `${baseUrl}${ZENALPHA_CARD.ctaHref}` }],
    };
  }
  const items = rec.primary.map((key): Item => {
    const c = courses.find((x) => x.key === key);
    return c
      ? { title: c.title, line: c.subtitle, href: `${baseUrl}/courses/${encodeURIComponent(c.id)}` }
      : { title: COURSE_KEY_LABELS[key].title, line: COURSE_KEY_LABELS[key].desc, href: `${baseUrl}/courses` };
  });
  return { heading: "Your recommended courses", items };
}

/** Recommendation email. Every dynamic value is HTML-escaped. */
export function buildRecommendationEmail(input: {
  firstName: string;
  rec: Recommendation;
  courses: ResolvedCourse[];
  baseUrl: string;
}): { subject: string; html: string } {
  const { heading, items } = itemsFor(input.rec, input.courses, input.baseUrl);
  const list = items
    .map(
      (i) =>
        `<li style="margin-bottom:10px;"><a href="${esc(i.href)}" style="color:#c4b5fd;font-weight:700;text-decoration:none;">${esc(i.title)}</a><br/><span style="color:#94a3b8;font-size:13px;">${esc(i.line)}</span></li>`
    )
    .join("");
  const subject =
    input.rec.kind === "package"
      ? `Your Personalized Plan: ${ZENALPHA_CARD.name} \uD83C\uDFAF`
      : "Your Personalized Courses \uD83C\uDFAF";
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;background:#0f0f1a;color:#e2e8f0;padding:32px;border-radius:16px;">
      <h2 style="color:#a78bfa;margin-bottom:4px;">Hey ${esc(input.firstName)}! 🎉</h2>
      <p style="color:#94a3b8;margin-bottom:24px;">Based on your survey answers, here's your personalized recommendation:</p>
      <div style="background:linear-gradient(135deg,rgba(124,58,237,0.18),rgba(236,72,153,0.08));border:1px solid rgba(124,58,237,0.3);border-radius:12px;padding:24px;margin-bottom:24px;">
        <h3 style="color:#ffffff;font-size:20px;margin:0 0 14px;">${esc(heading)}</h3>
        <ul style="color:#cbd5e1;padding-left:0;list-style:none;margin:0;">${list}</ul>
      </div>
      <a href="${esc(`${input.baseUrl}/login`)}"
        style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#ec4899);color:#ffffff;font-weight:700;padding:14px 32px;border-radius:10px;text-decoration:none;font-size:15px;">
        🚀 Login & Start Learning
      </a>
      <p style="color:#475569;font-size:12px;margin-top:24px;">— The CodingKida Team</p>
    </div>
  `;
  return { subject, html };
}
