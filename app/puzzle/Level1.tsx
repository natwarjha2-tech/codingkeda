"use client";
import { useState } from "react";

/**
 * Level 1 of the puzzle competition: the same 4 warm-up puzzles for everyone
 * (the design printed on the pamphlet). Checked right here in the browser and
 * NOT part of the competition score: Level 2 (random, timed, checked by the
 * server) decides the rank.
 */

type Shape = "triangle" | "square" | "circle" | "diamond";
type Opt = { text?: string; shape?: Shape };
type L1Question = {
  n: number; title: string; icon: "cube" | "bulb" | "code";
  prompt: string; options: Opt[]; answer: number;
  body?: "sequence" | "grid";
};

const QUESTIONS: L1Question[] = [
  { n: 1, title: "Pattern Challenge", icon: "cube", prompt: "What comes next in the sequence?", body: "sequence",
    options: [{ text: "28" }, { text: "30" }, { text: "32" }, { text: "36" }], answer: 1 },
  { n: 2, title: "Logic Riddle", icon: "bulb",
    prompt: "I have keys but no locks, space but no room and you can enter but can’t go outside. What am I?",
    options: [{ text: "A Map" }, { text: "A Keyboard" }, { text: "A Garden" }, { text: "A Game" }], answer: 1 },
  { n: 3, title: "Visual Reasoning", icon: "cube", prompt: "Which option will correctly complete the pattern?", body: "grid",
    options: [{ shape: "triangle" }, { shape: "square" }, { shape: "circle" }, { shape: "diamond" }], answer: 0 },
  { n: 4, title: "Coding Mindset", icon: "code",
    prompt: "A robot takes 3 steps forward, turns right, takes 2 steps, turns right again and takes 3 steps. Where will it be from the start?",
    options: [{ text: "Same position" }, { text: "2 steps away" }, { text: "3 steps away" }, { text: "5 steps away" }], answer: 1 },
];

const WHY = [
  "2, 6, 12, 20 → add 4, 6, 8, then 10: 20 + 10 = 30.",
  "A keyboard has keys, a space bar and an Enter key!",
  "Each row and column has one triangle, one square and one circle — the triangle is missing.",
  "Forward 3, right 2, then back 3: the robot ends 2 steps to the side of the start.",
];

export const LEVEL1_DONE_KEY = "ck_puzzle_level1_done";
export const LEVEL1_COUNT = QUESTIONS.length;

export default function Level1({ onLevel2, starting }: { onLevel2: () => void; starting: boolean }) {
  const [picked, setPicked] = useState<(number | null)[]>(QUESTIONS.map(() => null));
  const [checked, setChecked] = useState(false);
  const allAnswered = picked.every((p) => p !== null);
  const score = picked.filter((p, i) => p === QUESTIONS[i].answer).length;

  const check = () => {
    setChecked(true);
    try { localStorage.setItem(LEVEL1_DONE_KEY, "1"); } catch { /* ignore */ }
    setTimeout(() => document.getElementById("level2-prompt")?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
  };

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-6 text-center">
        <span className="inline-block rounded-full bg-[#EDE9FE] px-4 py-1.5 text-sm font-black text-[#6D28D9]">Level 1 · Warm-up</span>
        <h2 className="mt-3 text-3xl font-black md:text-4xl">Solve these {QUESTIONS.length} brain teasers 🧠</h2>
        <p className="mt-2 text-[#4B5563]">Just for practice — no timer. Finish them to unlock <b>Level 2</b>, the competition round.</p>
      </div>

      <div className="grid gap-5 md:grid-cols-2">
        {QUESTIONS.map((q, qi) => (
          <QuestionCard key={q.n} q={q} picked={picked[qi]} checked={checked}
            onPick={(i) => !checked && setPicked((p) => p.map((x, j) => (j === qi ? i : x)))} why={WHY[qi]} />
        ))}
      </div>

      {!checked ? (
        <div className="mt-8 text-center">
          <button onClick={check} disabled={!allAnswered}
            className="rounded-2xl bg-[#7C3AED] px-8 py-4 text-xl font-black text-white shadow-[0_6px_0_#5B21B6] transition hover:-translate-y-0.5 disabled:opacity-50">
            Check my answers ✓
          </button>
          {!allAnswered && <p className="mt-3 text-sm font-bold text-[#6B7280]">Answer all {QUESTIONS.length} puzzles to continue ({picked.filter((p) => p !== null).length}/{QUESTIONS.length})</p>}
        </div>
      ) : (
        <div id="level2-prompt" className="mx-auto mt-8 max-w-2xl rounded-[32px] border-2 border-[#DDD6FE] border-b-8 bg-gradient-to-br from-[#F5F3FF] via-white to-[#FEF3C7] p-6 text-center md:p-8">
          <div className="text-6xl">{score === QUESTIONS.length ? "🏆" : "🎉"}</div>
          <h3 className="mt-2 text-3xl font-black">Level 1 complete!</h3>
          <p className="mt-1 text-lg font-bold text-[#6D28D9]">You got {score} / {QUESTIONS.length} right</p>
          <p className="mx-auto mt-4 max-w-lg text-[#4B5563]">
            Now the real competition: <b>Level 2</b> has <b>5 new puzzles</b> picked just for you.
            The <b>timer starts when you press Start</b> — the most correct answers in the least time earns the 1st rank!
          </p>
          <button onClick={onLevel2} disabled={starting}
            className="mt-6 rounded-2xl bg-[#16A34A] px-8 py-4 text-xl font-black text-white shadow-[0_6px_0_#166534] transition hover:-translate-y-0.5 disabled:opacity-60">
            {starting ? "Getting your puzzles…" : "Start Level 2 →"}
          </button>
        </div>
      )}
    </div>
  );
}

function QuestionCard({ q, picked, checked, onPick, why }: {
  q: L1Question; picked: number | null; checked: boolean; onPick: (i: number) => void; why: string;
}) {
  const optionList = (
    <div className={q.body === "grid" ? "flex flex-col gap-2.5" : "mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5"}>
      {q.options.map((o, i) => {
        const on = picked === i;
        const right = checked && i === q.answer;
        const wrong = checked && on && i !== q.answer;
        const tone = right
          ? "bg-[#DCFCE7] text-[#14532D] ring-2 ring-[#16A34A]"
          : wrong ? "bg-[#FEE2E2] text-[#7F1D1D] ring-2 ring-[#DC2626]"
          : on ? "bg-[#7C3AED] text-white" : "bg-[#F3F0FF] text-[#1F1B3A] hover:bg-[#EDE9FE]";
        const letterTone = on && !checked ? "border-white text-white" : "border-[#3B0764] text-[#3B0764]";
        return (
          <button key={i} type="button" onClick={() => onPick(i)} aria-pressed={on} disabled={checked}
            className={`flex items-center gap-3 rounded-full px-3 py-2 text-left text-[1.05rem] font-semibold transition ${tone}`}>
            <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-base font-black ${letterTone}`}>{"ABCD"[i]}</span>
            {o.shape ? <ShapeIcon shape={o.shape} className="h-6 w-6" light={on && !checked} /> : <span>{o.text}</span>}
            {right && <span className="ml-auto pr-1 text-lg" aria-label="correct">✅</span>}
            {wrong && <span className="ml-auto pr-1 text-lg" aria-label="wrong">❌</span>}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="rounded-[28px] border-2 border-[#E9E3FF] bg-white p-5 shadow-[0_10px_30px_rgba(124,58,237,0.08)]">
      {/* Header: "Q1" pill on a purple title bar, icon on the right */}
      <div className="flex items-center gap-3">
        <div className="relative flex min-w-0 flex-1 items-center">
          <span className="relative z-10 rounded-full bg-gradient-to-b from-[#6D28D9] to-[#4C1D95] px-5 py-2 text-2xl font-black text-white shadow-[0_3px_0_#3B0764]">Q{q.n}</span>
          <span className="-ml-5 min-w-0 flex-1 truncate rounded-r-full bg-gradient-to-r from-[#6D28D9] to-[#8B5CF6] py-2.5 pl-8 pr-5 text-lg font-black text-white md:text-xl">{q.title}</span>
        </div>
        <HeaderIcon icon={q.icon} />
      </div>

      {q.body === "grid" ? (
        <>
          <p className="mt-4 text-[1.1rem] leading-snug text-[#1F1B3A]">{q.prompt}</p>
          <div className="mt-4 flex items-stretch gap-4">
            <ShapeGrid />
            <div className="w-px bg-[#4C1D95]/60" />
            <div className="flex-1">{optionList}</div>
          </div>
        </>
      ) : (
        <>
          <p className={`mt-4 text-[1.1rem] leading-snug text-[#1F1B3A] ${q.body === "sequence" ? "text-center" : ""}`}>{q.prompt}</p>
          {q.body === "sequence" && (
            <div className="mt-4 flex justify-center gap-2">
              {["2", "6", "12", "20"].map((v) => (
                <span key={v} className="flex h-12 w-12 items-center justify-center rounded-lg border-2 border-[#A78BFA] text-2xl font-bold text-[#6D28D9] sm:h-14 sm:w-16">{v}</span>
              ))}
              <span className="flex h-12 w-14 items-center justify-center rounded-lg border-[3px] border-[#4C1D95] text-2xl font-black text-[#6D28D9] sm:h-14 sm:w-20">?</span>
            </div>
          )}
          {optionList}
        </>
      )}

      {checked && <p className="mt-4 rounded-2xl bg-[#F5F3FF] px-4 py-2.5 text-sm font-semibold text-[#4C1D95]">💡 {why}</p>}
    </div>
  );
}

function ShapeGrid() {
  const rows: Shape[][] = [["triangle", "square", "circle"], ["circle", "triangle", "square"], ["square", "circle", "triangle"]];
  return (
    <div className="grid shrink-0 grid-cols-3 overflow-hidden rounded-lg border-[3px] border-[#3B0764]" aria-label="3 by 3 shape pattern, last box missing">
      {rows.flatMap((row, r) => row.map((s, c) => (
        <div key={`${r}${c}`} className={`flex h-14 w-14 items-center justify-center border-[#3B0764] sm:h-16 sm:w-16 ${c < 2 ? "border-r-[3px]" : ""} ${r < 2 ? "border-b-[3px]" : ""}`}>
          {r === 2 && c === 2
            ? <span className="text-3xl font-black text-[#7C3AED]">?</span>
            : <ShapeIcon shape={s} className="h-8 w-8 sm:h-9 sm:w-9" />}
        </div>
      )))}
    </div>
  );
}

function ShapeIcon({ shape, className, light }: { shape: Shape; className?: string; light?: boolean }) {
  const fill = light ? "#FFFFFF" : "#3B0764";
  return (
    <svg viewBox="0 0 40 40" className={className} aria-label={shape} role="img">
      {shape === "triangle" && <polygon points="20,4 37,35 3,35" fill={fill} />}
      {shape === "square" && <rect x="5" y="5" width="30" height="30" rx="2" fill={fill} />}
      {shape === "circle" && <circle cx="20" cy="20" r="16" fill={fill} />}
      {shape === "diamond" && <polygon points="20,4 36,20 20,36 4,20" fill="none" stroke={fill} strokeWidth="4" strokeLinejoin="round" />}
    </svg>
  );
}

function HeaderIcon({ icon }: { icon: L1Question["icon"] }) {
  const c = "#6D28D9";
  return (
    <svg viewBox="0 0 48 48" className="h-12 w-12 shrink-0" fill="none" stroke={c} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {icon === "cube" && (<>
        <path d="M24 6 40 14v20L24 42 8 34V14z" /><path d="M8 14l16 8 16-8M24 22v20" />
        <path d="M16 10l16 8" /><path d="M14 26l4 2M30 28l4-2" />
      </>)}
      {icon === "bulb" && (<>
        <path d="M17 30c-3-2.5-5-6-5-10a12 12 0 0 1 24 0c0 4-2 7.5-5 10v4H17z" /><path d="M19 40h10M20 34v-8l4 3 4-3v8" />
        <path d="M24 2v3M8 8l2 2M40 8l-2 2M3 20h3M42 20h3" />
      </>)}
      {icon === "code" && (<>
        <path d="M16 14 6 24l10 10M32 14l10 10-10 10M27 10l-6 28" strokeWidth="4" />
      </>)}
    </svg>
  );
}
