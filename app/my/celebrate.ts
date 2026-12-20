/**
 * Confetti burst (same moments as the mobile app: lesson finished the first time,
 * exercise passed, quiz finished, final test passed, coding problem solved).
 * Plain DOM + CSS animation, no library. Skipped when the student prefers reduced motion.
 */
const COLORS = ["#8B5CF6", "#EC4899", "#F59E0B", "#10B981", "#38BDF8", "#F43F5E", "#FACC15"];

export function celebrate(size: "small" | "big" = "small") {
  if (typeof window === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  const count = size === "big" ? 140 : 70;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:200";
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    const w = 6 + Math.random() * 6;
    const dur = 1800 + Math.random() * 1600;
    const drift = (Math.random() - 0.5) * 240;
    p.style.cssText = `position:absolute;top:-16px;left:${Math.random() * 100}%;width:${w}px;height:${w * (0.4 + Math.random() * 0.8)}px;` +
      `background:${COLORS[i % COLORS.length]};border-radius:${Math.random() < 0.3 ? "50%" : "2px"};opacity:.95`;
    p.animate(
      [
        { transform: "translate(0,0) rotate(0deg)", opacity: 1 },
        { transform: `translate(${drift}px, ${window.innerHeight + 40}px) rotate(${(Math.random() - 0.5) * 1080}deg)`, opacity: 0.9 },
      ],
      { duration: dur, delay: Math.random() * 400, easing: "cubic-bezier(.25,.6,.45,1)", fill: "forwards" },
    );
    layer.appendChild(p);
  }
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 4200);
}
