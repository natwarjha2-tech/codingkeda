"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { getToken, isGuestSession } from "@/services/auth";
import Level1, { LEVEL1_COUNT, LEVEL1_DONE_KEY } from "./Level1";
import { PuzzleTermsList } from "./PuzzleTerms";

type Q = { id: string; q: string; options: string[] };
type Entry = { score: number; total: number; timeTakenMs: number; createdAt: string };
type Props = {
  state: "not_started" | "open" | "closed";
  prize: string; count: number;
  dates: { start: string; close: string; announce: string };
  /** Students who have taken part (finished Level 1 + Level 2 and submitted); null if unknown. */
  participants: number | null;
  minParticipants: number;
  rewardedRanks: number;
};
const fmtN = (n: number) => n.toLocaleString("en-IN");

/** Answers locked by the server, waiting for the student to register / log in (kept 7 days). */
const PENDING_KEY = "ck_puzzle_pending";
const fmtMs = (ms: number) => `${(ms / 1000).toFixed(3)} s`;
const RETURN = encodeURIComponent("/puzzle");

/** A registered (not guest) student's token, or "". */
function accountToken(): string {
  const t = getToken();
  return t && !isGuestSession(t) ? t : "";
}

export default function PuzzleClient({ state, prize, count, dates, participants, minParticipants, rewardedRanks }: Props) {
  const [stage, setStage] = useState<"landing" | "terms" | "level1" | "playing" | "locking" | "needAccount" | "submitting" | "result">("landing");
  // Terms must be read (scrolled to the end) and accepted before Level 1 or Level 2 starts.
  const [afterTerms, setAfterTerms] = useState<"level1" | "level2">("level1");
  const [readToEnd, setReadToEnd] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const termsBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Very tall screen where the whole text already fits: nothing to scroll, so it counts as read.
    const el = termsBox.current;
    if (stage === "terms" && el && el.scrollHeight <= el.clientHeight + 24) setReadToEnd(true);
  }, [stage]);
  const openTerms = (next: "level1" | "level2") => {
    setMsg(""); setAfterTerms(next); setReadToEnd(false); setAgreed(false); setStage("terms");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };
  // Level 1 (warm-up) already finished on this device → offer to skip straight to Level 2.
  const [level1Done, setLevel1Done] = useState(false);
  useEffect(() => {
    try { setLevel1Done(localStorage.getItem(LEVEL1_DONE_KEY) === "1"); } catch { /* ignore */ }
  }, []);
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
            Ranks are decided by the <b>most correct answers in the least time</b>. The <b>1st rank</b> is rewarded with a {prize.toLowerCase()},
            and ranks 2–{rewardedRanks} also receive a reward. If students are still tied, CodingKida will send them one more challenge.
            Results are announced on <b>{dates.announce}</b> once at least {fmtN(minParticipants)} students have taken part (see the rules).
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

  if (stage === "terms") {
    const go = () => {
      if (!readToEnd || !agreed) return;
      if (afterTerms === "level2") { start(); return; }
      setStage("level1"); window.scrollTo({ top: 0, behavior: "smooth" });
    };
    return (
      <Card>
        <div className="text-center">
          <span className="inline-block rounded-full bg-[#EDE9FE] px-4 py-1.5 text-sm font-black text-[#6D28D9]">Step 1 · Read the rules</span>
          <h2 className="mt-3 text-3xl font-black">Terms &amp; Conditions</h2>
          <p className="mx-auto mt-2 max-w-xl text-[#4B5563]">
            Please read all the rules with your parent or guardian. Scroll to the end to continue.
          </p>
        </div>
        <div ref={termsBox}
          onScroll={(e) => { const el = e.currentTarget; if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) setReadToEnd(true); }}
          className="mt-5 max-h-[55vh] space-y-5 overflow-y-auto rounded-2xl border-2 border-[#DDD6FE] bg-[#FBFAFF] p-5 text-[#374151] md:p-7"
          tabIndex={0} aria-label="Competition Terms and Conditions">
          <PuzzleTermsList />
          <p className="pt-2 text-center font-black text-[#6D28D9]">— End of the Terms &amp; Conditions —</p>
        </div>
        {!readToEnd && <p className="mt-3 text-center text-sm font-bold text-[#92400E]">⬇ Scroll down and read to the end to continue</p>}
        <label className={`mx-auto mt-5 flex max-w-2xl items-start gap-3 rounded-2xl border-2 p-4 ${readToEnd ? "cursor-pointer border-[#C4B5FD] bg-white" : "border-[#E5E7EB] bg-[#F9FAFB] opacity-60"}`}>
          <input type="checkbox" className="mt-1 h-5 w-5 accent-[#7C3AED]" disabled={!readToEnd} checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          <span className="font-bold text-[#1F2937]">I have read and agree to the Terms &amp; Conditions. I understand this is a fair, skill-based competition and my parent or guardian agrees to my taking part.</span>
        </label>
        {msg && <p className="mt-3 text-center font-bold text-[#B91C1C]">{msg}</p>}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button onClick={() => setStage("landing")} className="rounded-2xl border-2 border-[#E5E7EB] bg-white px-5 py-3 font-black text-[#4B5563]">← Back</button>
          <button onClick={go} disabled={!readToEnd || !agreed || busy}
            className="rounded-2xl bg-[#7C3AED] px-8 py-4 text-xl font-black text-white shadow-[0_6px_0_#5B21B6] transition hover:-translate-y-0.5 disabled:opacity-50">
            {busy ? "Getting your puzzles…" : afterTerms === "level2" ? "I agree — Start Level 2 →" : "I agree — Start Level 1 →"}
          </button>
        </div>
      </Card>
    );
  }

  if (stage === "level1") {
    return (
      <>
        <Level1 onLevel2={start} starting={busy} />
        {msg && <p className="mt-4 text-center font-bold text-[#B91C1C]">{msg}</p>}
      </>
    );
  }

  if (stage === "playing" || stage === "locking") {
    const q = questions[idx];
    const last = idx === questions.length - 1;
    return (
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="rounded-full bg-[#EDE9FE] px-4 py-1.5 text-sm font-black text-[#6D28D9]">Level 2 · Puzzle {idx + 1} of {questions.length}</span>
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

  // Landing: the reward first.
  const open = state === "open";
  return (
    <div className="mx-auto max-w-6xl space-y-8">
      {/* ── Hero: reward + call to action ───────────────────────────── */}
      <div className="relative overflow-hidden rounded-[36px] bg-gradient-to-br from-[#1E1B4B] via-[#3B0764] to-[#4C1D95] p-7 text-white shadow-[0_40px_90px_-40px_rgba(76,29,149,0.95)] md:p-12">
        <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-25 [filter:invert(1)]" />
        <div aria-hidden className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#F59E0B]/30 blur-3xl" />
        <div aria-hidden className="pointer-events-none absolute -bottom-28 left-1/4 h-72 w-72 rounded-full bg-[#EC4899]/25 blur-3xl" />

        <div className="relative grid items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3.5 py-1.5 text-xs font-black uppercase tracking-[0.1em] text-[#FDE68A] ring-1 ring-white/20">
              🏆 Puzzle Competition · Classes 1–10 · Free
            </span>
            <h2 className="mt-5 text-4xl font-black leading-[1.05] md:text-[3.25rem]">
              1st Rank is rewarded with a{" "}
              <span className="bg-gradient-to-r from-[#FDE68A] via-[#FBBF24] to-[#F59E0B] bg-clip-text text-transparent">{prize}</span> 💻
            </h2>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-white/85">
              A <b className="text-white">fair, skill-based competition</b>. Ranks go by the <b className="text-white">most correct answers in the least time</b>, measured by our server in milliseconds.
            </p>

            {open ? (
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button onClick={() => openTerms("level1")} className="ck-btn ck-btn-sun text-lg md:text-xl">
                  Take part now →
                </button>
                {level1Done && (
                  <button onClick={() => openTerms("level2")} disabled={busy} className="ck-btn ck-btn-glass disabled:opacity-60">
                    Skip to Level 2 →
                  </button>
                )}
              </div>
            ) : (
              <div className="mt-8 w-fit rounded-2xl bg-white/10 px-5 py-4 font-black text-[#FDE68A] ring-1 ring-white/20">
                {state === "not_started" ? `The competition opens on ${dates.start}. See you then!` : "The competition has closed. Thank you for playing!"}
              </div>
            )}
            {msg && <p className="mt-3 font-bold text-[#FCA5A5]">{msg}</p>}
            <p className="mt-5 text-sm text-white/65">
              ✅ Free · No purchase needed · Register free to submit (with your parent&apos;s permission) ·{" "}
              <Link href="/puzzle/terms" className="font-bold text-white underline decoration-white/40 underline-offset-4 hover:decoration-white">Rules (Terms &amp; Conditions)</Link>
            </p>
          </div>

          {/* Reward tiers */}
          <div className="space-y-3">
            <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#FDE68A] via-[#FBBF24] to-[#F59E0B] p-6 text-[#451A03] shadow-[0_24px_50px_-20px_rgba(245,158,11,0.8)]">
              <div aria-hidden className="ck-shine pointer-events-none absolute inset-0 bg-[linear-gradient(110deg,transparent_30%,rgba(255,255,255,0.45)_50%,transparent_70%)]" />
              <div className="relative flex items-center gap-5">
                <span className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[22px] bg-white/70 text-5xl shadow-inner">💻</span>
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.14em] opacity-80">🥇 1st rank</p>
                  <p className="text-3xl font-black leading-tight">{prize}</p>
                  <p className="text-sm font-bold opacity-80">Brand and model chosen by CodingKida</p>
                </div>
              </div>
            </div>
            <div className="rounded-[24px] bg-white/10 p-5 ring-1 ring-white/15 backdrop-blur">
              <div className="flex items-center gap-4">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 text-3xl">🎁</span>
                <div>
                  <p className="text-xs font-black uppercase tracking-[0.14em] text-[#C4B5FD]">🥈 2nd – {rewardedRanks}th rank</p>
                  <p className="text-xl font-black">Rewards for every top-{rewardedRanks} student</p>
                  <p className="text-sm text-white/70">Revealed when the results are announced</p>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3 text-center">
              {[
                { e: "⏱", t: "Timed in ms" },
                { e: "🔀", t: "Random puzzle sets" },
                { e: "🤝", t: "Tie-break challenge" },
              ].map((f) => (
                <div key={f.t} className="rounded-2xl bg-white/5 px-2 py-3 ring-1 ring-white/10">
                  <div className="text-2xl">{f.e}</div>
                  <div className="mt-1 text-[11px] font-black uppercase tracking-wider text-white/75">{f.t}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ── How it works ─────────────────────────────────────────────── */}
      <div>
        <h3 className="text-center text-2xl font-black md:text-3xl">How it works</h3>
        <ol className="mt-6 grid gap-5 md:grid-cols-3">
          {[
            { n: 1, e: "📜", t: "Read the rules", d: "Read and accept the Terms & Conditions with your parent or guardian.", tint: "from-[#EDE9FE] to-white", ring: "ring-[#DDD6FE]" },
            { n: 2, e: "🧠", t: `Level 1 · ${LEVEL1_COUNT} warm-ups`, d: "Brain teasers for practice. Same for everyone, no timer, not used for ranking.", tint: "from-[#DCFCE7] to-white", ring: "ring-[#BBF7D0]" },
            { n: 3, e: "⚡", t: `Level 2 · ${count} puzzles`, d: "The real round. Every student gets a random set of puzzles. Most correct, least time.", tint: "from-[#FEF3C7] to-white", ring: "ring-[#FDE68A]" },
          ].map((s) => (
            <li key={s.n} className={`relative rounded-[26px] bg-gradient-to-b ${s.tint} p-6 ring-1 ${s.ring}`}>
              <div className="flex items-center gap-3">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">{s.e}</span>
                <span className="rounded-full bg-[#1E1B4B] px-2.5 py-0.5 text-xs font-black text-white">Step {s.n}</span>
              </div>
              <h4 className="mt-4 text-xl font-black text-[#1E1B4B]">{s.t}</h4>
              <p className="mt-1.5 leading-relaxed text-[#4B5563]">{s.d}</p>
            </li>
          ))}
        </ol>
      </div>

      {/* ── Participants + key dates ─────────────────────────────────── */}
      <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
        <ParticipantMeter participants={participants} min={minParticipants} />
        <div className="ck-card p-6">
          <h4 className="text-lg font-black text-[#1E1B4B]">📅 Key dates</h4>
          <ul className="mt-4 space-y-3">
            {[
              { l: "Competition opens", v: dates.start },
              { l: "Entries close*", v: dates.close },
              { l: "Results announced*", v: dates.announce },
            ].map((d) => (
              <li key={d.l} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F8F6FE] px-4 py-3">
                <span className="text-sm font-bold text-[#5B5F77]">{d.l}</span>
                <span className="font-black text-[#1E1B4B]">{d.v}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-relaxed text-[#6B7280]">* Rewards are given once at least {fmtN(minParticipants)} students have taken part. If that hasn&apos;t happened by {dates.close}, the competition stays open until it does.</p>
        </div>
      </div>
    </div>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="ck-card mx-auto max-w-4xl rounded-[32px] p-6 md:p-10">{children}</div>;
}
/** "N students have taken part" + progress towards the minimum needed for rewards. */
function ParticipantMeter({ participants, min }: { participants: number | null; min: number }) {
  if (participants === null) return null;
  const reached = participants >= min;
  const pct = Math.min(100, (participants / min) * 100);
  return (
    <div className="ck-card p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-black uppercase tracking-[0.12em] text-[#8B87A8]">👥 Students taken part</p>
          <p className="mt-1 text-4xl font-black text-[#1E1B4B]">{fmtN(participants)} <span className="text-lg font-bold text-[#8B87A8]">/ {fmtN(min)}</span></p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-black ${reached ? "bg-[#DCFCE7] text-[#15803D]" : "bg-[#F1ECFE] text-[#6D28D9]"}`}>
          {reached ? "🎉 Goal reached" : `${fmtN(min - participants)} to go`}
        </span>
      </div>
      <div className="mt-4 h-4 overflow-hidden rounded-full bg-[#F1ECFE]" role="progressbar" aria-valuemin={0} aria-valuemax={min} aria-valuenow={Math.min(participants, min)}>
        <div className="ck-shine h-full rounded-full bg-[linear-gradient(90deg,#7C3AED,#EC4899,#7C3AED)]" style={{ width: `${Math.max(pct, participants > 0 ? 2 : 0)}%` }} />
      </div>
      <p className="mt-3 text-sm leading-relaxed text-[#4B5563]">
        {reached
          ? <>The goal of {fmtN(min)} students is reached — rewards will be given!</>
          : <>Counted when a student finishes Level 1 + Level 2 and submits. Rewards are given once <b>{fmtN(min)}</b> students have taken part. Invite your friends!</>}
      </p>
    </div>
  );
}

function Stat({ label, value, tint }: { label: string; value: string; tint: string }) {
  return (
    <div className={`rounded-3xl p-5 ${tint}`}>
      <div className="font-mono text-3xl font-black">{value}</div>
      <div className="mt-1 text-sm font-bold opacity-80">{label}</div>
    </div>
  );
}
