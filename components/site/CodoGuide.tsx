"use client";
/* eslint-disable @next/next/no-img-element */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

/**
 * Codo, the website guide (public pages only — never in the classroom, admin,
 * login or payment pages).
 *
 * Behaves like the product tours on professional sites (Intercom, Appcues,
 * Duolingo, Notion):
 *  - any button can ask for a tip with `data-codo="Tap here to …"`;
 *  - a small tooltip sits NEXT to that button with an arrow, never on top of it;
 *  - moving to the next tip is a quick fade-out → fade-in at the new spot (it
 *    never slides across the page over the content);
 *  - each tip is shown once per page; tips go top-to-bottom in reading order;
 *  - it waits while the visitor is busy: scrolling, hovering the tip, clicking
 *    or typing, or when the browser tab is in the background;
 *  - when every tip on screen has been shown, Codo rests in the corner;
 *    tapping Codo starts the tips again. × hides tips for this visit.
 */
const SHOW_ON = ["/", "/courses", "/free-learning", "/learn", "/playground", "/for-schools", "/pricing", "/live-classes", "/weekly-challenge", "/about", "/faq"];
const TOP = 76;            // below the fixed navbar
const GAP = 10;            // space between the button and the tooltip
const READ_MS = 9000;      // time to read one tip before moving on
const SETTLE_MS = 650;     // wait after scrolling stops before showing a tip
const BUSY_MS = 12000;     // pause after the visitor clicks or types
const FADE_MS = 180;

type Place = "bottom" | "top" | "right" | "left";
type Box = { x: number; y: number; place: Place; arrow: number };

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

function onScreen(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.top >= TOP && r.bottom <= window.innerHeight - 8;
}

/** Best spot for the tooltip next to the button, without covering it. */
function layout(el: HTMLElement, tw: number, th: number): Box {
  const r = el.getBoundingClientRect();
  const W = window.innerWidth, H = window.innerHeight;
  const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const hx = clamp(cx - tw / 2, 8, W - tw - 8);
  const vy = clamp(cy - th / 2, TOP, H - th - 8);
  const options: Box[] = [
    { place: "bottom", x: hx, y: r.bottom + GAP, arrow: clamp(cx - hx, 16, tw - 16) },
    { place: "top", x: hx, y: r.top - th - GAP, arrow: clamp(cx - hx, 16, tw - 16) },
    { place: "right", x: r.right + GAP, y: vy, arrow: clamp(cy - vy, 14, th - 14) },
    { place: "left", x: r.left - tw - GAP, y: vy, arrow: clamp(cy - vy, 14, th - 14) },
  ];
  const fits = (b: Box) => b.x >= 8 && b.x + tw <= W - 8 && b.y >= TOP && b.y + th <= H - 8;
  return options.find(fits) ?? options[0];
}

/** Tip buttons on screen, in reading order (top to bottom, then left to right). */
function tipsOnScreen(): HTMLElement[] {
  return Array.from(document.querySelectorAll<HTMLElement>("[data-codo]"))
    .filter(onScreen)
    .sort((a, b) => {
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      return Math.abs(ra.top - rb.top) > 24 ? ra.top - rb.top : ra.left - rb.left;
    });
}

export default function CodoGuide() {
  const path = usePathname() || "/";
  const enabled = SHOW_ON.some((p) => (p === "/" ? path === "/" : path === p || path.startsWith(p + "/")));

  const [ready, setReady] = useState(false);
  const [hidden, setHidden] = useState(false);         // × pressed: tips off for this visit
  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [shown, setShown] = useState(false);           // tooltip faded in
  const [left, setLeft] = useState(0);                 // tips still to show on screen

  const tipRef = useRef<HTMLDivElement | null>(null);
  const seen = useRef<Set<string>>(new Set());
  const busyUntil = useRef(0);
  const hovering = useRef(false);
  const scrolling = useRef(false);
  const readTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fadeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const keyOf = (el: HTMLElement) => el.dataset.codo || "";
  const targetRef = useRef<HTMLElement | null>(null);
  useEffect(() => { targetRef.current = target; }, [target]);

  /** Re-place the tooltip at the current button and fade it in. */
  const reveal = useCallback(() => {
    const el = targetRef.current;
    if (!el || !tipRef.current) return;
    setBox(layout(el, tipRef.current.offsetWidth, tipRef.current.offsetHeight));
    requestAnimationFrame(() => setShown(true));
  }, []);

  // Reset on every page; start a moment after it opens.
  useEffect(() => {
    setReady(false); setTarget(null); setShown(false); setBox(null);
    seen.current = new Set();
    if (!enabled) return;
    try { setHidden(sessionStorage.getItem("ck_codo_min") === "1"); } catch { /* ignore */ }
    const t = setTimeout(() => setReady(true), 2200);
    return () => clearTimeout(t);
  }, [enabled, path]);

  /** Fade out, then show the next unseen tip on screen (or rest in the corner). */
  const advance = useCallback((markCurrent: boolean) => {
    if (readTimer.current) clearTimeout(readTimer.current);
    if (markCurrent && targetRef.current) seen.current.add(keyOf(targetRef.current));
    setShown(false);
    if (fadeTimer.current) clearTimeout(fadeTimer.current);
    fadeTimer.current = setTimeout(() => {
      const unseen = tipsOnScreen().filter((el) => !seen.current.has(keyOf(el)));
      const next = unseen[0] || null;
      setLeft(unseen.length);
      if (next && next === targetRef.current) reveal();
      else setTarget(next);
    }, FADE_MS);
  }, [reveal]);

  // After the tooltip has its size at the new spot, place it and fade it in.
  useLayoutEffect(() => {
    if (!target || !tipRef.current) { setBox(null); return; }
    setBox(layout(target, tipRef.current.offsetWidth, tipRef.current.offsetHeight));
    const t = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(t);
  }, [target]);

  // Reading timer: move on when the visitor has had time to read (unless busy).
  useEffect(() => {
    if (!target || !shown) return;
    const tick = () => {
      const busy = hovering.current || scrolling.current || document.hidden || Date.now() < busyUntil.current;
      if (busy) { readTimer.current = setTimeout(tick, 1500); return; }
      advance(true);
    };
    readTimer.current = setTimeout(tick, READ_MS);
    return () => { if (readTimer.current) clearTimeout(readTimer.current); };
  }, [target, shown, advance]);

  // Start, and re-check after scrolling settles. Hide while scrolling.
  useEffect(() => {
    if (!enabled || !ready || hidden) return;
    advance(false);
    let t: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      scrolling.current = true;
      setShown(false);
      if (t) clearTimeout(t);
      t = setTimeout(() => {
        scrolling.current = false;
        const cur = targetRef.current;
        // Same button still on screen: re-place and fade back in. Otherwise the next tip.
        if (cur && onScreen(cur)) reveal();
        else advance(false);
      }, SETTLE_MS);
    };
    const onBusy = (e: Event) => {
      if (tipRef.current && e.target instanceof Node && tipRef.current.contains(e.target)) return;
      busyUntil.current = Date.now() + BUSY_MS;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointerdown", onBusy, { passive: true });
    window.addEventListener("keydown", onBusy);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("pointerdown", onBusy);
      window.removeEventListener("keydown", onBusy);
      if (t) clearTimeout(t);
    };
  }, [enabled, ready, hidden, path, advance, reveal]);

  // Soft highlight on the button Codo is talking about.
  useEffect(() => {
    const el = shown && !hidden ? target : null;
    if (!el) return;
    el.classList.add("codo-target");
    return () => el.classList.remove("codo-target");
  }, [target, shown, hidden]);

  useEffect(() => () => { if (readTimer.current) clearTimeout(readTimer.current); if (fadeTimer.current) clearTimeout(fadeTimer.current); }, []);

  if (!enabled || !ready) return null;

  const hide = () => {
    setHidden(true); setShown(false); setTarget(null);
    try { sessionStorage.setItem("ck_codo_min", "1"); } catch { /* ignore */ }
  };
  const restart = () => {
    seen.current = new Set();
    setHidden(false);
    try { sessionStorage.removeItem("ck_codo_min"); } catch { /* ignore */ }
    advance(false);
  };

  const place = box?.place ?? "bottom";
  // The tooltip eases in from the button's side, a few pixels only.
  const from = place === "bottom" ? "translateY(-6px)" : place === "top" ? "translateY(6px)" : place === "right" ? "translateX(-6px)" : "translateX(6px)";
  const arrowStyle: React.CSSProperties = box
    ? place === "bottom" ? { top: -5, left: box.arrow - 5 }
      : place === "top" ? { bottom: -5, left: box.arrow - 5 }
        : place === "right" ? { left: -5, top: box.arrow - 5 }
          : { right: -5, top: box.arrow - 5 }
    : {};
  const arrowRot = place === "bottom" ? 45 : place === "top" ? 225 : place === "right" ? -45 : 135;
  const showCorner = hidden || !target;

  return (
    <>
      {!hidden && target && (
        <div ref={tipRef} role="dialog" aria-live="polite" aria-label="Codo's tip"
          onMouseEnter={() => { hovering.current = true; }} onMouseLeave={() => { hovering.current = false; }}
          className="codo-tip fixed z-40 w-[min(230px,calc(100vw-16px))] rounded-xl bg-white px-2.5 py-2 text-[#1E1B4B] shadow-[0_6px_20px_rgba(30,27,75,0.14)] ring-1 ring-[#E9E5FB]"
          style={{
            left: box?.x ?? -9999, top: box?.y ?? -9999,
            opacity: shown && box ? 1 : 0,
            transform: shown && box ? "none" : `${from} scale(.97)`,
            pointerEvents: shown ? "auto" : "none",
          }}>
          <span aria-hidden className="absolute h-2.5 w-2.5 bg-white ring-1 ring-[#E9E5FB] [clip-path:polygon(0_0,100%_0,0_100%)]"
            style={{ ...arrowStyle, transform: `rotate(${arrowRot}deg)` }} />
          <div className="flex items-start gap-2">
            <img src="/codo.jpg" alt="" className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-[#EDE9FE]" />
            <p className="min-w-0 flex-1 text-[12.5px] font-bold leading-snug">{target.dataset.codo}</p>
            <button onClick={hide} aria-label="Hide tips" className="-mr-1 -mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[13px] leading-none text-[#9CA3AF] hover:bg-[#F3F4F6] hover:text-[#374151]">×</button>
          </div>
          <div className="mt-1.5 flex items-center justify-end gap-1 pl-8">
            {left > 1 && (
              <button onClick={() => advance(true)} className="mr-auto rounded-md px-1.5 py-0.5 text-[11.5px] font-bold text-[#6B7280] hover:bg-[#F3F4F6]">Next tip</button>
            )}
            <button onClick={() => target.click()} className="rounded-md bg-[#7C3AED] px-2.5 py-1 text-[11.5px] font-black text-white hover:bg-[#6D28D9]">Show me</button>
          </div>
        </div>
      )}

      {/* Corner Codo: resting (tour done / nothing on screen) or tips hidden. Tap to start again. */}
      {showCorner && (
        <div className="codo-fade fixed bottom-5 right-5 z-40 flex items-center gap-2">
          {!hidden && !path.startsWith("/free-learning") && (
            <Link href="/free-learning" className="hidden rounded-full bg-white px-3.5 py-1.5 text-[12.5px] font-bold text-[#1E1B4B] shadow-[0_6px_20px_rgba(30,27,75,0.14)] ring-1 ring-[#E9E5FB] hover:bg-[#FAF9FF] sm:block">
              Try something free 🎈
            </Link>
          )}
          <button onClick={restart} aria-label="Codo: show me around" title="Codo: show me around"
            className="relative h-12 w-12 rounded-full shadow-[0_6px_20px_rgba(124,58,237,0.32)] transition-transform duration-200 hover:scale-105">
            <img src="/codo.jpg" alt="Codo" className="h-full w-full rounded-full border-[3px] border-white object-cover" />
            {hidden && <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[#22C55E] ring-2 ring-white" />}
          </button>
        </div>
      )}

      <style>{`
.codo-tip{transition:opacity ${FADE_MS}ms ease,transform ${FADE_MS + 60}ms cubic-bezier(.22,1,.36,1)}
@keyframes codoFade{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes codoRing{0%{box-shadow:0 0 0 0 rgba(124,58,237,.35)}100%{box-shadow:0 0 0 8px rgba(124,58,237,0)}}
.codo-fade{animation:codoFade .3s ease}
.codo-target{outline:2px solid rgba(124,58,237,.55);outline-offset:3px;animation:codoRing 1.4s ease-out 2}
@media (prefers-reduced-motion:reduce){.codo-tip{transition:opacity .15s}.codo-fade,.codo-target{animation:none}}
`}</style>
    </>
  );
}
