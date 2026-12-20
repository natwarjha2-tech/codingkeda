"use client";
import { useEffect, useRef } from "react";
import { api } from "@/app/my/api";
import { useCodoStop } from "@/app/my/media";

/**
 * Codo's fixed voice lines (same for every student, stored on the server — no AI cost):
 *   lesson_complete_prompt — "you finished the lesson, take the quiz?"
 *   quiz_complete_thanks   — thank-you after the quiz.
 * Fetched once per page load from /api/codo-scripts (text + stored audio).
 */
type Scripts = { text: Record<string, string>; audio: Record<string, string | null> };
let scriptsPromise: Promise<Scripts> | null = null;
export function loadCodoScripts(): Promise<Scripts> {
  if (!scriptsPromise) {
    scriptsPromise = api("/api/codo-scripts")
      .then((d) => ({ text: d.scripts || {}, audio: d.scriptsAudio || {} }))
      .catch(() => { scriptsPromise = null; return { text: {}, audio: {} }; });
  }
  return scriptsPromise;
}

/**
 * Codo popup (same as the mobile and desktop apps): Codo's picture, the line he
 * says out loud, a "Not now" / dismiss button and an optional accept button.
 * Codo stops talking when the popup closes, on a tab change or when the page is hidden.
 */
export default function CodoPrompt({ scriptKey, acceptLabel, rejectLabel, onAccept, onReject }: {
  scriptKey: "lesson_complete_prompt" | "quiz_complete_thanks";
  acceptLabel?: string;
  rejectLabel: string;
  onAccept?: () => void;
  onReject: () => void;
}) {
  const textRef = useRef<HTMLDivElement>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const stop = () => { if (audio.current) { audio.current.pause(); audio.current = null; } };
  useCodoStop(stop);

  useEffect(() => {
    let live = true;
    (async () => {
      const s = await loadCodoScripts();
      const text = s.text[scriptKey] || "";
      if (!live) return;
      if (!text) { onReject(); return; } // nothing to say: carry on as if dismissed
      if (textRef.current) textRef.current.textContent = text;
      let b64 = s.audio[scriptKey] || "";
      if (!b64) {
        try { const d = await api("/api/tts", { method: "POST", json: { text } }); b64 = d.audio || ""; } catch { /* no voice: text only */ }
      }
      if (!live || !b64) return;
      const a = new Audio(`data:audio/mpeg;base64,${b64}`);
      audio.current = a;
      a.play().catch(() => {});
    })();
    return () => { live = false; stop(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptKey]);

  return (
    <div className="fixed inset-0 z-[160] flex items-center justify-center bg-black/60 p-5" role="dialog" aria-modal="true">
      <div className="ck-pop w-full max-w-[400px] rounded-[18px] border border-violet-400/35 bg-[#1a1230] p-6 text-center shadow-[0_10px_30px_rgba(0,0,0,0.5)]">
        <img src="/codo.jpg" alt="Codo" className="mx-auto mb-3.5 h-[72px] w-[72px] rounded-full bg-[#0b0e14] object-cover" />
        <div ref={textRef} className="mb-5 min-h-[3em] text-[15px] font-medium leading-relaxed text-white/90">…</div>
        <div className="flex justify-center gap-3">
          <button onClick={() => { stop(); onReject(); }}
            className="flex-1 rounded-xl border border-white/15 bg-white/[0.08] px-4 py-3 text-sm font-bold text-slate-300 hover:bg-white/[0.14]">
            {rejectLabel}
          </button>
          {acceptLabel && onAccept && (
            <button onClick={() => { stop(); onAccept(); }}
              className="flex-1 rounded-xl px-4 py-3 text-sm font-bold hover:brightness-110" style={{ background: "#a78bfa", color: "#fff" }}>
              {acceptLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
