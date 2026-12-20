"use client";
/* eslint-disable @next/next/no-img-element */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Send } from "lucide-react";
import { api, ApiError } from "../api";
import { codoErrorText } from "../codo-messages";
import { useCodoStop } from "../media";
import CodoReport from "@/components/my/CodoReport";

type Msg = { role: "user" | "codo"; text: string; out?: boolean };
type Sparks = { balance: number; freeLeftToday: number; dailyFree: number; canAsk: boolean; guest: boolean };

/** Messages sent back with each question so Codo remembers the chat (same as the server limit). */
const HISTORY_TURNS = 8;

/**
 * Codo's answers use a little Markdown (**bold**, `code`, ``` blocks, bullets).
 * Rendered as React elements (no raw HTML), so it's safe.
 */
function Rich({ text }: { text: string }) {
  const parts = text.split(/```(\w+)?\n?([\s\S]*?)```/g);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) out.push(<Lines key={`t${i}`} text={parts[i]} />);
    if (parts[i + 2] !== undefined) {
      out.push(
        <pre key={`c${i}`} className="my-2 overflow-x-auto rounded-xl border border-white/10 bg-black/50 p-3 font-mono text-[12.5px] leading-relaxed text-emerald-200">
          {parts[i + 1] && <div className="mb-1 text-[10px] font-bold uppercase tracking-wide text-slate-500">{parts[i + 1]}</div>}
          {parts[i + 2].replace(/\n$/, "")}
        </pre>,
      );
    }
  }
  return <>{out}</>;
}
function Lines({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const bullet = /^\s*[*-]\s+/.test(line);
        const body = line.replace(/^\s*[*-]\s+/, "");
        if (!body.trim()) return <div key={i} className="h-2" />;
        return <div key={i} className={bullet ? "flex gap-2 pl-1" : ""}>{bullet && <span className="text-violet-300">•</span>}<span><Inline text={body} /></span></div>;
      })}
    </>
  );
}
function Inline({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) =>
        p.startsWith("**") && p.endsWith("**") ? <b key={i} className="font-extrabold text-white">{p.slice(2, -2)}</b>
        : p.startsWith("`") && p.endsWith("`") ? <code key={i} className="rounded bg-white/10 px-1 font-mono text-[12.5px] text-amber-200">{p.slice(1, -1)}</code>
        : <span key={i}>{p}</span>)}
    </>
  );
}

const QUICK = [
  "What is a for loop?",
  "How does recursion work?",
  "What is an array?",
  "Explain OOP in simple words",
  "What is Big-O notation?",
  "What's the difference between Python and Java?",
];

/** Codo AI Assistant — kids-friendly, full-width, beautiful chat. */
export default function CodoPage() {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [sparks, setSparks] = useState<Sparks | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const msgsRef = useRef<Msg[]>([]);
  useEffect(() => { msgsRef.current = msgs; }, [msgs]);

  useEffect(() => { api("/api/sparks").then((d) => setSparks(d)).catch(() => {}); }, []);

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [msgs.length]);

  // ── Codo's voice (same as desktop/mobile: Codo reads each answer aloud) ──
  const [voiceOn, setVoiceOn] = useState(true);
  const [speaking, setSpeaking] = useState<number | null>(null); // message index being read
  const [loadingVoice, setLoadingVoice] = useState<number | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const voiceToken = useRef(0);
  useEffect(() => { setVoiceOn(localStorage.getItem("ck_codo_voice") !== "off"); }, []);
  useEffect(() => () => { audio.current?.pause(); }, []);

  const stopVoice = () => {
    voiceToken.current++;
    if (audio.current) { audio.current.onended = null; audio.current.pause(); audio.current = null; }
    setSpeaking(null); setLoadingVoice(null);
  };
  const speak = async (index: number, say: string) => {
    stopVoice();
    const token = voiceToken.current;
    setLoadingVoice(index);
    try {
      const d = await api("/api/tts", { method: "POST", json: { text: say } });
      if (token !== voiceToken.current || !d.audio) return;
      const a = new Audio(`data:audio/mpeg;base64,${d.audio}`);
      audio.current = a;
      a.onended = () => { if (token === voiceToken.current) setSpeaking(null); };
      setSpeaking(index);
      await a.play().catch(() => setSpeaking(null)); // browser may block autoplay — the Listen button still works
    } catch { /* no voice right now — the text is still there */ }
    finally { if (token === voiceToken.current) setLoadingVoice(null); }
  };
  // Page hidden (another browser tab / minimised): Codo stops talking.
  useCodoStop(stopVoice);
  const toggleVoice = () => setVoiceOn((v) => {
    const n = !v;
    localStorage.setItem("ck_codo_voice", n ? "on" : "off");
    if (!n) stopVoice();
    return n;
  });

  const send = async (q = text) => {
    const question = q.trim();
    if (!question || busy) return;
    setText("");
    stopVoice();
    // Conversation memory: send the recent chat so "yes" continues the same topic.
    const history = msgs.filter((m) => !m.out).slice(-HISTORY_TURNS).map((m) => ({ role: m.role === "user" ? "user" : "codo", text: m.text }));
    setMsgs((m) => [...m, { role: "user", text: question }]);
    setBusy(true);
    try {
      const d = await api("/api/ai-mentor", { method: "POST", json: { question, mode: "general", history } });
      if (d.sparks) setSparks(d.sparks);
      const answer: string = d.answer || "Hmm, I couldn't find an answer right now. Try asking differently!";
      const index = msgsRef.current.length; // the answer's position (the question is already shown)
      setMsgs((m) => [...m, { role: "codo", text: answer, out: !!d.sparksExhausted }]);
      if (voiceOn && !d.sparksExhausted) void speak(index, answer);
    } catch (e) {
      // The server returns the student's spark counter with the error (the question was given back).
      const s = e instanceof ApiError ? (e.data?.sparks as typeof sparks | undefined) : undefined;
      if (s) setSparks(s);
      setMsgs((m) => [...m, { role: "codo", text: codoErrorText(e) }]);
    } finally { setBusy(false); }
  };

  const newChat = () => { stopVoice(); setMsgs([]); };

  const empty = msgs.length === 0;

  return (
    <div className={`-mx-4 md:-mx-6 flex h-[calc(100vh-48px)] flex-col bg-[#07070d]`}>
      {/* Top bar */}
      <div className="flex items-center gap-4 border-b border-violet-400/15 bg-gradient-to-r from-[#0d0b2a] to-[#1a0a3e] px-5 py-4">
        <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-sky-400 to-violet-500 shadow-[0_0_16px_rgba(139,92,246,0.4)]">
          <img src="/codo.jpg" alt="Codo" className="h-full w-full object-cover" />
        </div>
        <div>
          <h1 className="text-lg font-extrabold">Codo <span className="text-violet-300">🤖</span></h1>
          <p className="text-xs text-slate-400">Your friendly AI coding buddy · answers instantly from your course material</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {sparks && (
            <Link href="/my/sparks" title="Codo Sparks: free questions today and your sparks"
              className="flex items-center gap-2 rounded-full border border-amber-400/30 bg-gradient-to-r from-amber-400/15 to-orange-500/10 px-3 py-1 text-xs font-extrabold text-amber-200 transition hover:from-amber-400/25">
              {!sparks.guest && <span>🎁 {sparks.freeLeftToday} free</span>}
              <span>⚡ {sparks.balance}</span>
            </Link>
          )}
          <button onClick={toggleVoice} title={voiceOn ? "Codo reads answers aloud — click to mute" : "Codo's voice is off — click to turn on"}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition ${voiceOn ? "border-sky-400/30 bg-sky-400/10 text-sky-200" : "border-white/15 bg-white/5 text-slate-400"}`}>
            {voiceOn ? "🔊 Voice on" : "🔇 Voice off"}
          </button>
          {!empty && (
            <button onClick={newChat} title="Start a new chat (Codo forgets this one)"
              className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-bold text-slate-300 hover:bg-white/10">
              ✨ New chat
            </button>
          )}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-5 md:px-8">
        {empty && (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <div className="mb-4 flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl border-2 border-violet-400/30 bg-gradient-to-br from-sky-400 to-violet-500 shadow-[0_0_30px_rgba(139,92,246,0.3)]">
              <img src="/codo.jpg" alt="Codo" className="h-full w-full object-cover" />
            </div>
            <h2 className="text-2xl font-extrabold">Hi, I&apos;m Codo! 👋</h2>
            <p className="mt-1 max-w-md text-slate-400">I&apos;m CodingKida&apos;s AI coding buddy. Ask me anything about your lessons, programming concepts, or if you&apos;re stuck on a problem!</p>
            <div className="mt-6 grid max-w-2xl grid-cols-2 gap-2 md:grid-cols-3">
              {QUICK.map((q) => (
                <button key={q} onClick={() => send(q)}
                  className="flex items-center gap-2 rounded-xl border border-violet-400/25 bg-violet-500/10 px-4 py-3 text-left text-sm font-semibold text-slate-300 transition hover:-translate-y-0.5 hover:border-violet-400/50 hover:bg-violet-500/20">
                  <ArrowRight size={12} className="shrink-0 text-violet-400" /> {q}
                </button>
              ))}
            </div>
          </div>
        )}

        {!empty && (
          <div className="mx-auto max-w-3xl space-y-5">
            {msgs.map((m, i) => (
              <div key={i} className={`flex gap-3 ${m.role === "user" ? "flex-row-reverse" : ""}`}>
                {m.role === "codo" && (
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-sky-400 to-violet-500 shadow-[0_0_10px_rgba(139,92,246,0.3)]">
                    <img src="/codo.jpg" alt="Codo" className="h-full w-full object-cover" />
                  </div>
                )}
                <div className={`max-w-[80%] rounded-2xl px-5 py-3.5 text-sm leading-relaxed ${m.role === "user" ? "ml-auto rounded-tr-sm bg-gradient-to-br from-violet-600 to-violet-500 shadow-[0_3px_12px_rgba(139,92,246,0.35)]" : "rounded-tl-sm border border-white/10 bg-[#1a1a2e] text-slate-200"}`}>
                  <div className={`mb-0.5 flex items-center gap-2 text-[10px] font-bold ${m.role === "user" ? "text-violet-200/70" : "text-sky-400"}`}>
                    {m.role === "user" ? "You" : "🤖 Codo"}
                    {m.role === "codo" && !m.out && (
                      <button onClick={() => (speaking === i || loadingVoice === i ? stopVoice() : speak(i, m.text))}
                        title={speaking === i ? "Stop" : "Hear Codo read it"}
                        className="ml-auto rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-bold text-sky-300 hover:bg-white/10">
                        {loadingVoice === i ? "⏳ Loading…" : speaking === i ? "⏹ Stop" : "🔊 Listen"}
                      </button>
                    )}
                  </div>
                  {m.role === "codo" ? <div className="space-y-0.5"><Rich text={m.text} /></div> : <div className="whitespace-pre-wrap">{m.text}</div>}
                  {m.role === "codo" && !m.out && !sparks?.guest && <CodoReport text={m.text} context="mentor" />}
                  {m.out && (
                    <Link href={sparks?.guest ? "/signup" : "/my/sparks"}
                      className="mt-3 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-extrabold text-[#431407]">
                      ⚡ {sparks?.guest ? "Sign up free" : "Get more Codo Sparks"}
                    </Link>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-violet-400/30 bg-gradient-to-br from-sky-400 to-violet-500">
                  <img src="/codo.jpg" alt="" className="h-full w-full object-cover" />
                </div>
                <div className="flex items-center gap-2 rounded-2xl rounded-tl-sm border border-white/10 bg-[#1a1a2e] px-5 py-4">
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:0.15s]" />
                  <span className="h-2 w-2 animate-bounce rounded-full bg-violet-400 [animation-delay:0.3s]" />
                </div>
              </div>
            )}
            <div ref={end} />
          </div>
        )}
      </div>

      {/* Input bar */}
      <div className="border-t border-white/10 bg-[#0e0e18] px-4 py-4 md:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && send()}
            placeholder="Ask Codo a coding question…"
            disabled={busy}
            className="flex-1 rounded-2xl border border-violet-400/25 bg-[#1a1a2e] px-5 py-3.5 text-sm outline-none transition placeholder:text-slate-500 focus:border-violet-400 focus:shadow-[0_0_0_3px_rgba(139,92,246,0.15)] disabled:opacity-50"
          />
          <button
            onClick={() => send()}
            disabled={busy || !text.trim()}
            className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-500 shadow-[0_3px_14px_rgba(139,92,246,0.5)] transition hover:shadow-[0_5px_20px_rgba(139,92,246,0.7)] hover:brightness-110 disabled:opacity-50"
          >
            <Send size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}
