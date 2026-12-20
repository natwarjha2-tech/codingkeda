"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, apiCached } from "../api";
import { useMy } from "../MyContext";
import { celebrate } from "../celebrate";
import { Loading, PageHeader } from "@/components/my/ui";
import MonacoEditor, { type EditorHandle } from "@/components/my/MonacoEditor";
import { getDefaultStarter } from "@/components/my/monaco";

/**
 * Weekly Coding Challenge — same as the mobile app (weekly-challenge.tsx +
 * coding screen with weekly=1): one program a week for every student, solve it
 * (all tests pass) for a medal, coins and XP. Uses /api/weekly-coding,
 * /api/weekly-coding/submit and /api/weekly-coding/leaderboard.
 */

type Sample = { input: string; expectedOutput: string };
type Exercise = { id: string; title: string; description: string; difficulty?: string | null; language?: string | null; starterCode?: string | null; inputFormat?: string | null; outputFormat?: string | null; constraints?: string | null; samples?: Sample[] };
type Info = {
  week: { key: string; start: string; end: string }; reward: number; xp?: number;
  rewards?: { champion: number; finalist: number; solver: number };
  completed: boolean; coinsEarned?: number; medal?: { icon: string; label: string } | null; exercise: Exercise | null;
};
type Board = { leaderboard: { rank: number; name: string; weeksSolved: number; isCurrentUser: boolean }[]; currentUserRank: { rank: number } | null; totalSolvers: number };
type Result = { passed: boolean; total_tests: number; passed_tests: number; message: string; results: { test_case: number; passed: boolean; input: string; expected: string; actual: string; is_hidden: boolean }[] };

const LANG_LABEL: Record<string, string> = { c: "C", cpp: "C++", java: "Java", python: "Python" };
// Judge0 ids (same as the mobile app's language list).
const JUDGE0: Record<string, number> = { c: 50, cpp: 54, java: 62, python: 71, javascript: 63 };
const DIFF_COLOR: Record<string, string> = { easy: "#22c55e", medium: "#f59e0b", hard: "#ef4444" };
const fmtDay = (iso: string) => { const d = new Date(`${iso}T00:00:00`); return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-IN", { day: "numeric", month: "short" }); };

export default function WeeklyChallengePage() {
  const { refreshCoins } = useMy();
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState("");
  const [board, setBoard] = useState<Board | null>(null);
  const [coding, setCoding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [submitErr, setSubmitErr] = useState("");
  const editor = useRef<EditorHandle>(null);

  const load = useCallback((force = false) => {
    setErr("");
    const get = <T,>(p: string, fn: (d: T) => void): Promise<void> =>
      force ? api<T>(p).then(fn) : apiCached<T>(p, fn);
    get<Info>("/api/weekly-coding", setInfo).catch((e) => setErr(e instanceof Error ? e.message : "Couldn't load this week's challenge."));
    get<Board>("/api/weekly-coding/leaderboard", setBoard).catch(() => setBoard({ leaderboard: [], currentUserRank: null, totalSolvers: 0 }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const ex = info?.exercise;
  const lang = (ex?.language || "java").toLowerCase();
  const diff = (ex?.difficulty || "medium").toLowerCase();
  const storeKey = ex && info ? `ck_weekly_code_${info.week.key}_${ex.id}` : "";
  const startCode = (() => {
    if (!ex) return "";
    try { const saved = localStorage.getItem(storeKey); if (saved) return saved; } catch { /* ignore */ }
    return ex.starterCode || getDefaultStarter(lang === "cpp" ? "c" : lang);
  })();

  const submit = async () => {
    if (!ex) return;
    const code = editor.current?.getValue() || "";
    if (!code.trim()) { setSubmitErr("Please write your solution before submitting."); return; }
    setBusy(true); setSubmitErr(""); setResult(null);
    try {
      const d: Result = await api("/api/weekly-coding/submit", { method: "POST", json: { exerciseId: ex.id, source_code: code, language_id: JUDGE0[lang] ?? 62 } });
      setResult(d);
      if (d.passed) { refreshCoins(); load(true); celebrate("big"); }
    } catch (e) { setSubmitErr(e instanceof Error ? e.message : "Submission failed. Please try again."); }
    finally { setBusy(false); }
  };

  const header = <PageHeader icon="🔥" title="Weekly Challenge" sub="One coding program a week — solve it to win a medal, coins and XP" back="/my/dashboard" />;
  if (err) return <div className="w-full pt-2">{header}<div className="py-10 text-center text-slate-400">{err} <button onClick={() => load(true)} className="ml-1 font-bold text-violet-300 underline">Retry</button></div></div>;
  if (!info) return <div className="w-full pt-2">{header}<Loading text="Loading this week's challenge..." /></div>;

  return (
    <div className="w-full space-y-5 pt-2">
      {header}
      {!ex ? (
        <div className="rounded-2xl border border-white/10 bg-[#161626]/75 py-14 text-center text-slate-400">No challenge this week yet. Check back soon!</div>
      ) : (
        <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="space-y-5">
            {/* This week's problem (mobile card) */}
            <section className="rounded-[18px] border border-[rgba(108,71,255,0.3)] bg-[rgba(108,71,255,0.1)] p-5">
              <div className="mb-1.5 text-xs font-bold text-slate-400">📅 {fmtDay(info.week.start)} – {fmtDay(info.week.end)}</div>
              <h2 className="mb-2.5 text-xl font-extrabold">{ex.title}</h2>
              <div className="mb-3 flex flex-wrap gap-1.5 text-[11.5px] font-bold">
                {ex.language && <span className="rounded-[10px] border border-[rgba(196,181,253,0.4)] px-2.5 py-0.5 text-[#c4b5fd]">{LANG_LABEL[lang] || ex.language}</span>}
                <span className="rounded-[10px] border px-2.5 py-0.5 capitalize" style={{ color: DIFF_COLOR[diff] || "#f59e0b", borderColor: `${DIFF_COLOR[diff] || "#f59e0b"}66` }}>{diff}</span>
                <span className="rounded-[10px] border border-[rgba(251,191,36,0.5)] px-2.5 py-0.5 text-[#fbbf24]">🪙 up to {info.reward} coins · +{info.xp ?? 50} XP</span>
              </div>
              <p className="whitespace-pre-line text-[13.5px] leading-5 text-slate-200">{ex.description}</p>
              {(ex.inputFormat || ex.outputFormat || ex.constraints) && (
                <div className="mt-3 space-y-1 text-[12.5px] text-slate-300">
                  {ex.inputFormat && <div><b className="text-slate-200">Input:</b> {ex.inputFormat}</div>}
                  {ex.outputFormat && <div><b className="text-slate-200">Output:</b> {ex.outputFormat}</div>}
                  {ex.constraints && <div><b className="text-slate-200">Constraints:</b> {ex.constraints}</div>}
                </div>
              )}
              {!!ex.samples?.length && (
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {ex.samples.slice(0, 2).map((s, i) => (
                    <div key={i} className="rounded-xl bg-black/30 p-3 font-mono text-xs">
                      <div className="mb-1 font-sans font-bold text-slate-400">Example {i + 1}</div>
                      <div className="text-slate-400">Input</div><pre className="whitespace-pre-wrap text-violet-100">{s.input || "(none)"}</pre>
                      <div className="mt-1 text-slate-400">Output</div><pre className="whitespace-pre-wrap text-emerald-200">{s.expectedOutput}</pre>
                    </div>
                  ))}
                </div>
              )}

              {info.completed ? (
                <div className="mt-4 rounded-xl bg-[rgba(34,197,94,0.12)] p-3">
                  <div className="text-[13.5px] font-bold text-[#4ade80]">
                    {info.medal ? `${info.medal.icon} ${info.medal.label}` : "✅ Solved"} this week! You earned {info.coinsEarned ?? 0} coins and {info.xp ?? 50} XP.
                  </div>
                  {!coding && <button onClick={() => setCoding(true)} className="mt-1 text-[13px] font-bold text-[#a78bfa] hover:underline">Open the code again →</button>}
                </div>
              ) : !coding && (
                <button onClick={() => setCoding(true)} className="mt-4 w-full rounded-[14px] bg-[#6C47FF] py-3.5 text-[15px] font-extrabold text-white transition hover:brightness-110">Start coding ▶</button>
              )}

              <div className="mt-4 space-y-1 text-[12.5px] text-slate-300">
                <div className="mb-0.5 font-bold text-slate-200">Pass every test case to win coins:</div>
                <div>🥇 1st to solve · {info.rewards?.champion ?? 15} coins</div>
                <div>🥈 2nd–3rd to solve · {info.rewards?.finalist ?? 10} coins</div>
                <div>🪙 Everyone else who solves it · {info.rewards?.solver ?? 5} coins</div>
                <div className="pt-2 text-center text-[11.5px] text-slate-500">A new challenge comes every Monday.</div>
              </div>
            </section>

            {/* Code editor (mobile: coding screen with weekly=1) */}
            {coding && (
              <section className="overflow-hidden rounded-2xl border border-white/10 bg-black">
                <div className="flex items-center justify-between border-b border-white/10 bg-white/5 px-4 py-2 text-xs font-bold text-slate-300">
                  <span>💻 {LANG_LABEL[lang] || lang} · Main</span>
                  <span className="text-slate-500">Your code is saved on this device</span>
                </div>
                <div className="h-[420px]">
                  <MonacoEditor ref={editor} value={startCode} resetKey={storeKey} language={lang === "cpp" ? "c" : lang} theme="dark"
                    onChange={(v) => { try { localStorage.setItem(storeKey, v); } catch { /* ignore */ } }} />
                </div>
                <div className="flex flex-wrap items-center gap-3 border-t border-white/10 bg-white/5 px-4 py-3">
                  <button onClick={submit} disabled={busy} className="rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-6 py-2.5 text-sm font-extrabold text-white disabled:opacity-60">
                    {busy ? "Running against test cases…" : "Submit ✓"}
                  </button>
                  {submitErr && <span className="text-sm font-semibold text-red-400">{submitErr}</span>}
                </div>
                {result && (
                  <div className="border-t border-white/10 p-4">
                    <div className={`mb-3 rounded-xl p-3 text-sm font-bold ${result.passed ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{result.message}</div>
                    <div className="space-y-1.5">
                      {result.results.map((r) => (
                        <div key={r.test_case} className="rounded-lg bg-white/[0.04] px-3 py-2 font-mono text-xs">
                          <div className={`font-sans font-bold ${r.passed ? "text-emerald-300" : "text-red-300"}`}>{r.passed ? "✓" : "✗"} Test {r.test_case}{r.is_hidden ? " (hidden)" : ""}</div>
                          {!r.is_hidden && !r.passed && (
                            <div className="mt-1 grid gap-1 text-slate-400 sm:grid-cols-3">
                              <span>In: <span className="text-slate-200">{r.input}</span></span>
                              <span>Expected: <span className="text-emerald-200">{r.expected}</span></span>
                              <span>Got: <span className="text-red-200">{r.actual}</span></span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* This week's solvers (mobile leaderboard) */}
          <section className="rounded-2xl border border-white/10 bg-[#161626]/75 p-4">
            <h3 className="mb-2.5 text-base font-extrabold">🏆 This week&apos;s solvers</h3>
            {!board ? <div className="py-6 text-center text-sm text-slate-400">Loading…</div>
              : !board.leaderboard.length ? <div className="py-6 text-center text-sm text-slate-400">Nobody has solved it yet. Be the first!</div>
                : (
                  <>
                    {board.currentUserRank && <div className="mb-2 text-[13px] font-bold text-[#a78bfa]">You are #{board.currentUserRank.rank} of {board.totalSolvers} solvers</div>}
                    <div className="space-y-1.5">
                      {board.leaderboard.map((r) => (
                        <div key={r.rank} className={`flex items-center gap-3 rounded-xl border p-3 ${r.isCurrentUser ? "border-[rgba(167,139,250,0.6)] bg-[rgba(108,71,255,0.12)]" : "border-white/[0.06] bg-white/[0.04]"}`}>
                          <span className="w-9 text-[15px] font-extrabold">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : `#${r.rank}`}</span>
                          <span className="flex-1 truncate text-sm font-semibold">{r.name}{r.isCurrentUser ? " (You)" : ""}</span>
                          <span className="text-xs font-bold text-slate-400">{r.weeksSolved} wk{r.weeksSolved === 1 ? "" : "s"}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
          </section>
        </div>
      )}
    </div>
  );
}
