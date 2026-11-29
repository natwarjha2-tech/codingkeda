/**
 * "Sunny Classroom" — the bright, kid-friendly look of My Classroom.
 *
 * Same style as the public website (cream background, Nunito, CodingKida
 * purple + sunny yellow, chunky "pressable" buttons) and the patterns used by
 * top kids' learning apps (Duolingo-style 3D buttons, colourful icon tiles,
 * white rounded cards, a friendly mascot).
 *
 * Pages are converted one by one. A page listed in BRIGHT_ROUTES gets the bright
 * shell (sidebar + top bar); every other page keeps the dark look until it is
 * redone, so nothing ever looks half-converted.
 */
const BRIGHT_ROUTES: (string | RegExp)[] = [
  "/my/dashboard",
];

export function isBrightRoute(pathname: string): boolean {
  return BRIGHT_ROUTES.some((r) => (typeof r === "string" ? pathname === r || pathname.startsWith(r + "/") : r.test(pathname)));
}

/** Colour palette (matches the public site). */
export const SUN = {
  bg: "#FFFBF5",       // warm cream page
  ink: "#1E1B4B",      // main text (deep indigo, softer than black)
  muted: "#6B7280",
  line: "#EDE9FE",     // soft lavender borders
  purple: "#7C3AED",
  purpleDark: "#5B21B6",
  yellow: "#FFD84D",
  yellowDark: "#E0A800",
  green: "#22C55E",
  greenDark: "#15803D",
  orange: "#F97316",
  pink: "#EC4899",
};

/** Chunky 3D button (Duolingo / public-site style). Pass the base + darker edge colour. */
export const chunky = "border-b-[5px] active:translate-y-[3px] active:border-b-2 transition-all";
