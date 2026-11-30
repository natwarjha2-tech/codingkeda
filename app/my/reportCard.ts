"use client";
/**
 * Weekly report as a picture (PNG) for parents, drawn on a canvas (no library).
 * 1080 × auto (portrait, WhatsApp-friendly), large clear text, aligned tiles.
 */

export type ReportCardData = {
  studentName: string;
  weekLabel: string;
  learningTime: string;
  activeDays: number;
  activeNames: string[];
  lessons: number;
  quizzes: number;
  avgScore: number;
  solved: number;
  coinsWeek: number;
  badgesWeek: number;
  weeklyChallenges: number;
  coinBalance: number;
  lessonsTotal: number;
  achievementsTotal: number;
  daily: string[];                 // "• Mon 23 Nov — 33 min · 2 quizzes"
  courses: { title: string; pct: number; done: number; total: number }[];
  motivation: string;
};

const W = 1080;
const PAD = 64;
const FONT = "'Nunito', 'Segoe UI', Arial, sans-serif";

function roundRect(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/** Cut text to fit `max` px, adding "…". */
function fit(c: CanvasRenderingContext2D, text: string, max: number): string {
  if (c.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && c.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}

export async function drawReportCard(d: ReportCardData): Promise<Blob> {
  const daily = d.daily.slice(0, 7);
  const courses = d.courses.slice(0, 5);
  // Height: header + 2 rows of tiles + overall + day-by-day + courses + footer.
  // (Matches the layout below exactly, so nothing is cut off and there's no empty space.)
  const H = 340 + (2 * 166 + 24 + 34) + 160
    + (daily.length ? 70 + daily.length * 52 + 70 : 0)
    + (courses.length ? 70 + courses.length * 86 + 24 : 0)
    + 120 + 90;

  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const c = cv.getContext("2d")!;
  try { await document.fonts?.ready; } catch { /* ignore */ }

  // Background
  c.fillStyle = "#F7F5FF";
  c.fillRect(0, 0, W, H);

  // Header band
  const g = c.createLinearGradient(0, 0, W, 300);
  g.addColorStop(0, "#5B21B6"); g.addColorStop(0.55, "#7C3AED"); g.addColorStop(1, "#DB2777");
  c.fillStyle = g;
  c.fillRect(0, 0, W, 300);
  c.fillStyle = "rgba(255,255,255,0.10)";
  c.beginPath(); c.arc(W - 90, 40, 170, 0, Math.PI * 2); c.fill();

  c.fillStyle = "#FDE68A";
  c.font = `800 30px ${FONT}`;
  c.fillText("📊  WEEKLY LEARNING REPORT", PAD, 88);
  c.fillStyle = "#FFFFFF";
  c.font = `900 64px ${FONT}`;
  c.fillText(fit(c, d.studentName, W - PAD * 2), PAD, 172);
  c.font = `700 32px ${FONT}`;
  c.fillStyle = "rgba(255,255,255,0.88)";
  c.fillText(`🗓  ${d.weekLabel}`, PAD, 230);
  c.font = `800 28px ${FONT}`;
  c.fillStyle = "rgba(255,255,255,0.95)";
  c.textAlign = "right";
  c.fillText("CodingKida", W - PAD, 230);
  c.textAlign = "left";

  // This week — 2 rows × 3 tiles
  let y = 300 + 40;
  const gap = 24;
  const tw = (W - PAD * 2 - gap * 2) / 3;
  const th = 166;
  const tiles: { e: string; v: string; l: string; col: string }[] = [
    { e: "⏱", v: d.learningTime, l: "Learning time", col: "#7C3AED" },
    { e: "📅", v: `${d.activeDays} / 7`, l: "Active days", col: "#DB2777" },
    { e: "✅", v: String(d.lessons), l: "Lessons done", col: "#16A34A" },
    { e: "📝", v: d.quizzes ? `${d.quizzes} · ${d.avgScore}%` : "0", l: "Quizzes · avg", col: "#2563EB" },
    { e: "💻", v: String(d.solved), l: "Exercises solved", col: "#0891B2" },
    { e: "🪙", v: `+${d.coinsWeek}`, l: "Coins earned", col: "#D97706" },
  ];
  tiles.forEach((t, i) => {
    const x = PAD + (i % 3) * (tw + gap);
    const ty = y + Math.floor(i / 3) * (th + gap);
    c.fillStyle = "#FFFFFF";
    roundRect(c, x, ty, tw, th, 26); c.fill();
    c.fillStyle = t.col;
    roundRect(c, x, ty, 10, th, 5); c.fill();
    c.font = `400 38px ${FONT}`;
    c.fillText(t.e, x + 30, ty + 56);
    c.fillStyle = "#1E1B4B";
    c.font = `900 46px ${FONT}`;
    c.fillText(fit(c, t.v, tw - 60), x + 30, ty + 112);
    c.fillStyle = "#6B7280";
    c.font = `700 25px ${FONT}`;
    c.fillText(t.l, x + 30, ty + 146);
  });
  y += 2 * th + gap + 34;

  // Overall strip
  c.fillStyle = "#EDE9FE";
  roundRect(c, PAD, y, W - PAD * 2, 120, 26); c.fill();
  const overall = [
    `🏅 ${d.badgesWeek} badge${d.badgesWeek === 1 ? "" : "s"} this week`,
    `🔥 ${d.weeklyChallenges} challenges (total)`,
    `🪙 ${d.coinBalance} coins balance`,
  ];
  c.fillStyle = "#4C1D95";
  c.font = `800 27px ${FONT}`;
  const ow = (W - PAD * 2) / 3;
  overall.forEach((t, i) => { c.textAlign = "center"; c.fillText(fit(c, t, ow - 20), PAD + ow * i + ow / 2, y + 72); });
  c.textAlign = "left";
  y += 120 + 40;

  const section = (title: string) => {
    c.fillStyle = "#1E1B4B";
    c.font = `900 36px ${FONT}`;
    c.fillText(title, PAD, y + 40);
    y += 70;
  };

  // Day by day
  if (daily.length) {
    section("🗓  Day by day");
    c.fillStyle = "#FFFFFF";
    roundRect(c, PAD, y, W - PAD * 2, daily.length * 52 + 30, 24); c.fill();
    c.font = `700 28px ${FONT}`;
    daily.forEach((line, i) => {
      const clean = line.replace(/^•\s*/, "");
      const [day, rest] = clean.split(" — ");
      const ly = y + 52 + i * 52;
      c.fillStyle = "#7C3AED";
      c.fillText(day || "", PAD + 28, ly);
      c.fillStyle = "#374151";
      c.font = `600 27px ${FONT}`;
      c.fillText(fit(c, rest || "", W - PAD * 2 - 260), PAD + 230, ly);
      c.font = `700 28px ${FONT}`;
    });
    y += daily.length * 52 + 30 + 40;
  }

  // Course progress
  if (courses.length) {
    section("📚  Course progress");
    courses.forEach((co) => {
      c.fillStyle = "#1E1B4B";
      c.font = `800 29px ${FONT}`;
      c.fillText(fit(c, co.title, W - PAD * 2 - 260), PAD, y + 30);
      c.textAlign = "right";
      c.fillStyle = "#6B7280";
      c.font = `700 25px ${FONT}`;
      c.fillText(`${co.done}/${co.total} lessons · ${co.pct}%`, W - PAD, y + 30);
      c.textAlign = "left";
      c.fillStyle = "#E5E1F8";
      roundRect(c, PAD, y + 46, W - PAD * 2, 18, 9); c.fill();
      const bg = c.createLinearGradient(PAD, 0, W - PAD, 0);
      bg.addColorStop(0, "#7C3AED"); bg.addColorStop(1, "#EC4899");
      c.fillStyle = bg;
      roundRect(c, PAD, y + 46, Math.max(18, ((W - PAD * 2) * Math.min(100, co.pct)) / 100), 18, 9); c.fill();
      y += 86;
    });
    y += 24;
  }

  // Footer
  c.fillStyle = "#FFF7E6";
  roundRect(c, PAD, y, W - PAD * 2, 120, 26); c.fill();
  c.fillStyle = "#92400E";
  c.font = `800 27px ${FONT}`;
  c.fillText(fit(c, `💬 ${d.motivation}`, W - PAD * 2 - 56), PAD + 28, y + 52);
  c.font = `600 24px ${FONT}`;
  c.fillStyle = "#B45309";
  c.fillText(`Lessons completed so far: ${d.lessonsTotal} · Achievements: ${d.achievementsTotal}`, PAD + 28, y + 92);
  c.fillStyle = "#9CA3AF";
  c.font = `700 22px ${FONT}`;
  c.textAlign = "center";
  c.fillText("Team CodingKida · www.codingkida.com", W / 2, H - 34);
  c.textAlign = "left";

  return new Promise((resolve, reject) => cv.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not create the image."))), "image/png"));
}
