"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getToken, isGuestSession } from "@/services/auth";

type Q = { id: string; q: string; options: string[] };
type Entry = { score: number; total: number; timeTakenMs: number; createdAt: string };
type Props = {
  state: "not_started" | "open" | "closed";
  prize: string; count: number;
  dates: { start: string; close: string; announce: string };
};

/** Answers locked by the server, waiting for the student to register / log in (kept 7 days). */
const PENDING_KEY = "ck_puzzle_pending";
const fmtMs = (ms: number) => `${(ms / 1000).toFixed(3)} s`;
const RETURN = encodeURIComponent("/puzzle");

/** A registered (not guest) student's token, or "". */
function accountToken(): string {
  const t = getToken();
  return t && !isGuestSession(t) ? t : "";
}

export default function PuzzleClient({ state, prize, count, dates }: Props) {
  const [stage, setStage] = useState<"landing" | "playing" | "locking" | "needAccount" | "submitting" | "result">("landing");
  const [questions, setQuestions] = useState<Q[]>([]);
  const [startToken, setStartToken] = useState("");
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([]);
  const [lockedMs, setLockedMs] = useState(0);
  const [entry, setEntry] = useState<Entry | null>(null);
  const [already, setAlready] = useState(false);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // Live timer on screen (the official time is measured by the server).
  const startedAt = useRef(0);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (stage !== "playing") return;
    const t = setInterval(() => setElapsed(Date.now() - startedAt.current), 100);
    return () => clearInterval(t);
  }, [stage]);

  const submit = useCallback(async (finishToken: string) => {
    const token = accountToken();
    if (!token) { setStage("needAccount"); return; }
    setStage("submitting"); setMsg("");
    try {
      const res = await fetch("/api/puzzle/submit", {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ finishToken }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.status === 401) { setStage("needAccount"); return; }
      if (!res.ok || !d.success) throw new Error(d.message || "Could not submit. Please try again.");
      localStorage.removeItem(PENDING_KEY);
      setEntry(d.entry); setAlready(!!d.alreadySubmitted); setStage("result");
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Could not submit. Please try again.");
      setStage("needAccount");
    }
  }, []);

  // Coming back after registering / logging in: submit the locked answers. Already took part: show the score.
  useEffect(() => {
    const token = accountToken();
    let pending: { finishToken: string; timeTakenMs: number } | null = null;
    try { pending = JSON.parse(localStorage.getItem(PENDING_KEY) || "null"); } catch { /* ignore */ }
    (async () => {
      if (token) {
        const d = await fetch("/api/puzzle/submit", { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);
        if (d?.entry) { localStorage.removeItem(PENDING_KEY); setEntry(d.entry); setAlready(true); setStage("result"); return; }
      }
      if (pending?.finishToken) {
        setLockedMs(pending.timeTakenMs || 0);
        if (token) submit(pending.finishToken); else setStage("needAccount");
      }
    })();
  }, [submit]);

  const start = async () => {
    setBusy(true); setMsg("");
    try {
      const res = await fetch("/api/puzzle/start", { method: "POST" });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.message || "Could not start. Please try again.");
      setQuestions(d.questions); setStartToken(d.token);
      setAnswers(new Array(d.questions.length).fill(null)); setIdx(0);
      startedAt.current = Date.now(); setElapsed(0); setStage("playing");
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not start. Please try again."); }
    finally { setBusy(false); }
  };

  const lockAnswers = async () => {
    if (answers.some((a) => a === null)) { setMsg("Please answer every question."); return; }
    setStage("locking"); setMsg("");
    try {
      const res = await fetch("/api/puzzle/finish", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: startToken, answers }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.success) throw new Error(d.message || "Could not submit. Please try again.");
      localStorage.setItem(PENDING_KEY, JSON.stringify({ finishToken: d.finishToken, timeTakenMs: d.timeTakenMs }));
      setLockedMs(d.timeTakenMs);
      await submit(d.finishToken);
    } catch (e) { setMsg(e instanceof Error ? e.message : "Could not submit. Please try again."); setStage("playing"); }
  };

  // ── Screens ────────────────────────────────────────────────────────────────
  if (stage === "result" && entry) {
    const perfect = entry.score === entry.total;
    return (
      <Card>
        <div className="text-center">
          <div className="text-6xl">{perfect ? "🏆" : "🎉"}</div>
          <h2 className="mt-3 text-3xl font-black">{already ? "You've already taken part!" : "Your entry is in!"}</h2>
          <div className="mt-6 grid gap-3 sm:grid-cols-2">
            <Stat label="Correct answers" value={`${entry.score} / ${entry.total}`} tint="bg-[#DCFCE7] text-[#166534]" />
            <Stat label="Your time" value={fmtMs(entry.timeTakenMs)} tint="bg-[#E0F2FE] text-[#075985]" />
          </div>
          <p className="mx-auto mt-6 max-w-xl text-[#4B5563]">
            The <b>1st rank</b> goes to the student with the <b>most correct answers in the least time</b> and is awarded the {prize.toLowerCase()}.
            If students are still tied, CodingKida will send them one more challenge. The result will be announced on <b>{dates.announce}</b>.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/my/dashboard" className="rounded-2xl bg-[#7C3AED] px-6 py-3 font-black text-white shadow-[0_5px_0_#5B21B6]">Start learning to code free →</Link>
            <Link href="/puzzle/terms" className="rounded-2xl border-2 border-[#DDD6FE] bg-white px-6 py-3 font-black text-[#6D28D9]">Competition rules</Link>
          </div>
        </div>
      </Card>
    );
  }

  if (stage === "needAccount" || stage === "submitting") {
    return (
      <Card>
        <div className="text-center">
          <div className="text-6xl">🔒</div>
          <h2 className="mt-3 text-3xl font-black">Your answers are locked!</h2>
          {lockedMs > 0 && <p className="mt-2 text-lg text-[#4B5563]">Your time: <b className="font-mono">{fmtMs(lockedMs)}</b></p>}
          {stage === "submitting" ? (
            <p className="mt-6 font-bold text-[#6D28D9]">Submitting your entry…</p>
          ) : (
            <>
              <p className="mx-auto mt-4 max-w-lg text-[#4B5563]">
                To enter the competition and see your score, <b>register for free</b> (your parent or guardian gives permission
                during sign-up). Already have an account? Just log in. Your answers and time are saved — registering does not add to your time.
              </p>
              {msg && <p className="mt-3 font-bold text-[#B91C1C]">{msg}</p>}
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <Link href={`/login?mode=signup&redirect=${RETURN}`} className="rounded-2xl bg-[#7C3AED] px-6 py-3 font-black text-white shadow-[0_5px_0_#5B21B6]">Register free &amp; submit</Link>
                <Link href={`/login?redirect=${RETURN}`} className="rounded-2xl border-2 border-[#DDD6FE] bg-white px-6 py-3 font-black text-[#6D28D9]">I have an account — Log in</Link>
              </div>
              <p className="mt-4 text-sm text-[#6B7280]">After signing up, log in and you&apos;ll come back here to finish.</p>
            </>
          )}
        </div>
      </Card>
    );
  }

  if (stage === "playing" || stage === "locking") {
    const q = questions[idx];
    const last = idx === questions.length - 1;
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full bg-[#EDE9FE] px-4 py-1.5 text-sm font-black text-[#6D28D9]">Puzzle {idx + 1} of {questions.length}</span>
          <span className="rounded-full bg-[#FEF3C7] px-4 py-1.5 font-mono text-sm font-black text-[#92400E]" aria-label="Time">⏱ {(elapsed / 1000).toFixed(1)} s</span>
        </div>
        <div className="mt-3 h-2.5 overflow-hidden rounded-full bg-[#EDE9FE]">
          <div className="h-full rounded-full bg-gradient-to-r from-[#7C3AED] to-[#EC4899] transition-all" style={{ width: `${((idx + 1) / questions.length) * 100}%` }} />
        </div>
        <h2 className="mt-6 text-2xl font-black leading-snug md:text-3xl">{q.q}</h2>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {q.options.map((o, i) => {
            const on = answers[idx] === i;
            return (
              <button key={i} onClick={() => setAnswers((a) => a.map((x, j) => (j === idx ? i : x)))} disabled={stage === "locking"}
                className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-lg font-bold transition ${on ? "border-[#7C3AED] bg-[#F5F3FF] shadow-[0_4px_0_#7C3AED]" : "border-[#E5E7EB] bg-white hover:border-[#C4B5FD]"}`}>
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-base font-black ${on ? "bg-[#7C3AED] text-white" : "bg-[#F3F4F6] text-[#4B5563]"}`}>{"ABCD"[i]}</span>
                {o}
              </button>
            );
          })}
        </div>
        {msg && <p className="mt-4 font-bold text-[#B91C1C]">{msg}</p>}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setIdx((i) => Math.max(0, i - 1))} disabled={idx === 0 || stage === "locking"} className="rounded-2xl border-2 border-[#E5E7EB] bg-white px-5 py-3 font-black text-[#4B5563] disabled:opacity-40">← Back</button>
          {last ? (
            <button onClick={lockAnswers} disabled={answers[idx] === null || stage === "locking"} className="rounded-2xl bg-[#16A34A] px-7 py-3 text-lg font-black text-white shadow-[0_5px_0_#166534] disabled:opacity-50">
              {stage === "locking" ? "Locking answers…" : "Submit ✓"}
            </button>
          ) : (
            <button onClick={() => { setMsg(""); setIdx((i) => i + 1); }} disabled={answers[idx] === null} className="rounded-2xl bg-[#7C3AED] px-7 py-3 text-lg font-black text-white shadow-[0_5px_0_#5B21B6] disabled:opacity-50">Next →</button>
          )}
        </div>
      </Card>
    );
  }

  // Landing: the prize first.
  return (
    <Card>
      <div className="grid items-center gap-8 md:grid-cols-[1fr_1.2fr]">
        <div className="relative mx-auto flex h-56 w-56 items-center justify-center rounded-[40px] bg-gradient-to-br from-[#FDE68A] via-[#FBCFE8] to-[#C4B5FD] text-[7rem] shadow-[0_12px_0_#A78BFA] md:h-64 md:w-64" aria-hidden>
          💻
          <span className="absolute -right-3 -top-3 flex h-14 w-14 items-center justify-center rounded-full bg-white text-4xl shadow-lg">🏆</span>
        </div>
        <div>
          <span className="inline-block rounded-full bg-[#FEF3C7] px-4 py-1.5 text-sm font-black text-[#92400E]">🏆 Puzzle Competition · Classes 1–10</span>
          <h2 className="mt-3 text-3xl font-black leading-tight md:text-4xl">1st Rank wins a <span className="text-[#7C3AED]">{prize}</span>!</h2>
          <p className="mt-3 text-lg text-[#4B5563]">
            Solve <b>{count} brain puzzles</b>. The student with the <b>most correct answers in the least time</b> takes the 1st rank.
            Every player gets different puzzles!
          </p>
          <ul className="mt-4 space-y-1.5 text-[#374151]">
            <li>📅 Competition: <b>{dates.start}</b> to <b>{dates.close}</b></li>
            <li>🏆 Result announced: <b>{dates.announce}</b></li>
            <li>⏱ Your time is counted in milliseconds — be quick and careful!</li>
            <li>🤝 Still tied? One more CodingKida challenge decides.</li>
            <li>✅ Free · No purchase needed · Register free to submit (with your parent&apos;s permission)</li>
          </ul>
          {state === "open" ? (
            <button onClick={start} disabled={busy} className="mt-6 rounded-2xl bg-[#7C3AED] px-8 py-4 text-xl font-black text-white shadow-[0_6px_0_#5B21B6] transition hover:-translate-y-0.5 disabled:opacity-60">
              {busy ? "Getting your puzzles…" : "Take part now →"}
            </button>
          ) : (
            <div className="mt-6 rounded-2xl border-2 border-dashed border-[#C4B5FD] bg-[#F5F3FF] px-5 py-4 font-black text-[#6D28D9]">
              {state === "not_started" ? `The competition opens on ${dates.start}. See you then!` : "The competition has closed. Thank you for playing!"}
            </div>
          )}
          {msg && <p className="mt-3 font-bold text-[#B91C1C]">{msg}</p>}
          <p className="mt-4 text-sm text-[#6B7280]">The timer starts when you press Start. <Link href="/puzzle/terms" className="font-bold text-[#6D28D9] underline">Competition rules (Terms &amp; Conditions)</Link></p>
        </div>
      </div>
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-4xl rounded-[32px] border-2 border-[#DDD6FE] border-b-8 bg-white p-6 md:p-10">{children}</div>;
}
function Stat({ label, value, tint }: { label: string; value: string; tint: string }) {
  return (
    <div className={`rounded-3xl p-5 ${tint}`}>
      <div className="font-mono text-3xl font-black">{value}</div>
      <div className="mt-1 text-sm font-bold opacity-80">{label}</div>
    </div>
  );
}
