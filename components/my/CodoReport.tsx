"use client";
import { useState } from "react";
import { api } from "@/app/my/api";

/**
 * "⚑ Report answer" under a Codo (AI) answer — same as the mobile app.
 * Sends the answer text to /api/codo/report; support sees it in the admin chat-reports queue.
 */
export default function CodoReport({ text, context }: { text: string; context?: string }) {
  const [state, setState] = useState<"idle" | "pick" | "sending" | "done">("idle");
  const [msg, setMsg] = useState("");

  const send = async (reasonCode: "off_topic" | "abusive") => {
    setState("sending"); setMsg("");
    try {
      const d = await api("/api/codo/report", { method: "POST", json: { text, reasonCode, ...(context ? { context } : {}) } });
      setState("done"); setMsg(d?.message || "Thanks! Our team will check this answer.");
    } catch (e) {
      setState("idle"); setMsg(e instanceof Error ? e.message : "Could not send. Please try again in a moment.");
    }
  };

  if (!text) return null;
  return (
    <div className="mt-2 text-[11px]">
      {state === "pick" ? (
        <span className="inline-flex flex-wrap items-center gap-1.5">
          <span className="font-semibold text-white/60">What is wrong?</span>
          <button onClick={() => send("off_topic")} className="rounded-full border border-white/15 px-2.5 py-0.5 font-bold text-white/80 hover:bg-white/10">Wrong answer</button>
          <button onClick={() => send("abusive")} className="rounded-full border border-red-400/30 px-2.5 py-0.5 font-bold text-red-300 hover:bg-red-400/10">Harmful or inappropriate</button>
          <button onClick={() => setState("idle")} className="px-1.5 font-bold text-white/50 hover:text-white">Cancel</button>
        </span>
      ) : (
        <button onClick={() => state === "idle" && setState("pick")} disabled={state !== "idle"}
          className="font-semibold text-white/45 hover:text-white/80 disabled:hover:text-white/45">
          {state === "done" ? "✓ Reported" : state === "sending" ? "Sending…" : "⚑ Report answer"}
        </button>
      )}
      {msg && <span className="ml-2 text-white/60">{msg}</span>}
    </div>
  );
}
