"use client";
import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ArrowRight, X, Sparkles, Loader2 } from "lucide-react";
import { useAuthRedirect } from "@/hooks/useAuthRedirect";
import RecommendationCards from "@/components/survey/RecommendationCards";
import { CLASS_CHOICES, EXPERIENCE_CHOICES, LANGUAGE_CHOICES } from "@/app/lib/survey/questions";
import { nextQuestion, pruneAnswers, questionPath, type DraftAnswers, type QuestionId } from "@/app/lib/survey/flow";
import { parseSurveyInput, EMAIL_RE } from "@/app/lib/survey/validate";
import { recommend } from "@/app/lib/survey/recommend";
import { saveSurveyResult } from "@/app/lib/survey/storage";
import { SURVEY_VERSION, type SurveyResult } from "@/app/lib/survey/types";

function PremiumInput({ type = "text", placeholder, value, onChange, autoFocus }: {
  type?: string; placeholder: string; value: string;
  onChange: (v: string) => void; autoFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type={type} placeholder={placeholder} value={value} autoFocus={autoFocus}
      onChange={e => onChange(e.target.value)}
      onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
      className="w-full px-5 py-4 rounded-2xl text-white text-sm font-medium outline-none transition-all duration-200 placeholder:text-slate-600"
      style={{
        background: "rgba(255,255,255,0.05)",
        border: focused ? "1.5px solid rgba(124,58,237,0.8)" : "1.5px solid rgba(255,255,255,0.08)",
        boxShadow: focused ? "0 0 20px rgba(124,58,237,0.2)" : "none",
      }}
    />
  );
}

function OptionCard({ selected, onClick, emoji, label, desc }: { selected: boolean; onClick: () => void; emoji: string; label: string; desc?: string; }) {
  return (
    <motion.button type="button" whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={onClick}
      className="relative w-full flex items-center gap-3 px-4 py-3.5 rounded-xl text-left transition-all duration-200"
      style={{ background: selected ? "rgba(124,58,237,0.2)" : "rgba(255,255,255,0.04)", border: selected ? "1.5px solid rgba(124,58,237,0.7)" : "1.5px solid rgba(255,255,255,0.08)", boxShadow: selected ? "0 0 16px rgba(124,58,237,0.2)" : "none" }}>
      {selected && (<motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 20 }} className="absolute top-2 right-2 w-4 h-4 rounded-full flex items-center justify-center" style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }}><Check size={8} strokeWidth={3} className="text-white" /></motion.span>)}
      <span className="text-xl">{emoji}</span>
      <div><p className="font-semibold text-sm" style={{ color: selected ? "#e9d5ff" : "#e2e8f0" }}>{label}</p>{desc && <p className="text-xs mt-0.5" style={{ color: "rgba(148,163,184,0.6)" }}>{desc}</p>}</div>
    </motion.button>
  );
}

const HEADINGS: Record<QuestionId, { q: string; sub: string }> = {
  contact: { q: "Let's get to know you 👋", sub: "We'll personalize your learning path" },
  class: { q: "Which class are you in?", sub: "Helps us match the right curriculum" },
  experience: { q: "How comfortable are you with coding?", sub: "Be honest — we'll match you perfectly!" },
  language: { q: "Which language do you know or like most?", sub: "We'll pick courses in that language" },
};

export default function SurveyModal({ onClose }: { onClose: () => void }) {
  const triggerLogin = useAuthRedirect();
  const [step, setStep] = useState(0);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<SurveyResult | null>(null);
  const [form, setForm] = useState<DraftAnswers>({ name: "", email: "" });

  const path = questionPath(form);
  const current = path[Math.min(step, path.length - 1)];
  const email = (form.email ?? "").trim();
  const firstName = (form.name ?? "").trim().split(" ")[0];

  // The current question is answered when the flow has moved past it.
  const canNext = (() => {
    if (current === "contact") return (form.name ?? "").trim().length >= 2 && EMAIL_RE.test(email);
    if (current === "class") return !!form.classNumber;
    if (current === "experience") return !!form.experience;
    return !!form.language;
  })();
  const isLast = canNext && nextQuestion(form) === "done";

  const update = (patch: DraftAnswers) => setForm(f => pruneAnswers({ ...f, ...patch }));

  const submit = () => {
    setAnalyzing(true);
    const payload = { v: SURVEY_VERSION, name: form.name, email, classNumber: form.classNumber, experience: form.experience, language: form.language };
    const ask = fetch("/api/survey/submit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(async (res) => (res.ok ? ((await res.json()).result as SurveyResult | undefined) ?? null : null))
      .catch(() => null);
    const pause = new Promise(r => setTimeout(r, 2000));
    Promise.all([ask, pause]).then(([server]) => {
      let r = server;
      if (!r) {
        // Server unreachable: show a local preview (labels only) so the student is never stuck.
        const parsed = parseSurveyInput(payload);
        if (parsed.ok) r = { v: SURVEY_VERSION, classBand: parsed.value.classBand, recommendation: recommend(parsed.value), courses: [] };
      }
      if (r) saveSurveyResult(r);
      else localStorage.setItem("surveyCompleted", "true");
      setResult(r);
      setAnalyzing(false);
    });
  };

  const restart = () => { setResult(null); setStep(0); setForm({ name: "", email: "" }); };
  const finish = () => { onClose(); triggerLogin(); };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center px-4" style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(10px)" }} onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div initial={{ opacity: 0, scale: 0.85, y: 40 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.85, y: 40 }} transition={{ type: "spring", stiffness: 300, damping: 28 }} className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-3xl px-7 py-8 relative" style={{ background: "linear-gradient(145deg,#0f0a1e,#130d28)", border: "1px solid rgba(124,58,237,0.25)", boxShadow: "0 24px 80px rgba(0,0,0,0.7), 0 0 50px rgba(124,58,237,0.08)" }}>
        <button onClick={onClose} className="absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-all"><X size={14} /></button>
        <AnimatePresence mode="wait" initial={false}>
          {!analyzing && !result && (
            <motion.div key="survey" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <p className="text-[10px] font-bold uppercase tracking-widest mb-5" style={{ color: "rgba(167,139,250,0.8)" }}>✦ Course Finder</p>
              <div className="mb-6"><div className="flex justify-between mb-1.5"><span className="text-xs text-purple-400 font-semibold">Step {step + 1} of {path.length}</span><span className="text-xs text-slate-500">{Math.round(((step + 1) / path.length) * 100)}%</span></div><div className="h-1 rounded-full" style={{ background: "rgba(255,255,255,0.08)" }}><motion.div className="h-full rounded-full" style={{ background: "linear-gradient(to right,#7c3aed,#ec4899)" }} initial={false} animate={{ width: `${((step + 1) / path.length) * 100}%` }} transition={{ duration: 0.4, ease: "easeOut" }} /></div></div>
              <div className="mb-5"><h2 className="text-xl font-extrabold text-white mb-1">{current === "class" && firstName ? `Hi ${firstName}! 👋 Which class are you in?` : HEADINGS[current].q}</h2><p className="text-slate-400 text-xs">{HEADINGS[current].sub}</p></div>
              <div style={{ minHeight: 160 }}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={current} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.16 }}>
                    {current === "contact" && (<div className="flex flex-col gap-3"><PremiumInput placeholder="Your full name" value={form.name ?? ""} onChange={v => update({ name: v })} autoFocus /><div><PremiumInput type="email" placeholder="you@example.com" value={form.email ?? ""} onChange={v => update({ email: v })} />{email && !EMAIL_RE.test(email) && <p className="text-xs text-red-400 mt-1.5 ml-1">Please enter a valid email address</p>}</div></div>)}
                    {current === "class" && (<div className="grid grid-cols-4 gap-2">{CLASS_CHOICES.map(opt => { const sel = form.classNumber === opt.value; return (<motion.button key={opt.value} type="button" whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={() => update({ classNumber: opt.value })} className="rounded-xl py-3 text-center transition-all duration-200" style={{ background: sel ? "rgba(124,58,237,0.22)" : "rgba(255,255,255,0.04)", border: sel ? "1.5px solid rgba(124,58,237,0.7)" : "1.5px solid rgba(255,255,255,0.08)", boxShadow: sel ? "0 0 16px rgba(124,58,237,0.25)" : "none" }}><p className="text-[9px] uppercase tracking-wider" style={{ color: "rgba(148,163,184,0.6)" }}>Class</p><p className="font-extrabold text-lg leading-tight" style={{ color: sel ? "#e9d5ff" : "#e2e8f0" }}>{opt.value}</p></motion.button>); })}</div>)}
                    {current === "experience" && (<div className="flex flex-col gap-2.5">{EXPERIENCE_CHOICES.map(opt => <OptionCard key={opt.value} selected={form.experience === opt.value} onClick={() => update({ experience: opt.value })} emoji={opt.emoji} label={opt.label} desc={opt.desc} />)}</div>)}
                    {current === "language" && (<div className="flex flex-col gap-2.5">{LANGUAGE_CHOICES.map(opt => <OptionCard key={opt.value} selected={form.language === opt.value} onClick={() => update({ language: opt.value })} emoji={opt.emoji} label={opt.label} desc={opt.desc} />)}</div>)}
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="flex items-center justify-between mt-6 pt-5 border-t border-white/8">
                <button onClick={() => setStep(s => Math.max(0, s - 1))} className={`px-4 py-2 rounded-xl text-slate-400 hover:text-white text-sm font-semibold transition-all hover:bg-white/5 ${step === 0 ? "invisible" : ""}`}>← Back</button>
                <motion.button whileHover={canNext ? { scale: 1.05, boxShadow: "0 6px 20px rgba(124,58,237,0.5)" } : {}} whileTap={canNext ? { scale: 0.96 } : {}} onClick={() => canNext && (isLast ? submit() : setStep(s => s + 1))} className="flex items-center gap-2 px-6 py-2.5 rounded-xl font-bold text-sm transition-all duration-200" style={{ background: canNext ? "linear-gradient(135deg,#7c3aed,#ec4899)" : "rgba(255,255,255,0.06)", color: canNext ? "white" : "#475569", cursor: canNext ? "pointer" : "not-allowed", boxShadow: canNext ? "0 4px 14px rgba(124,58,237,0.35)" : "none" }}>{isLast ? <span>Get My Recommendation ✨</span> : <><span>Continue</span><ArrowRight size={14} /></>}</motion.button>
              </div>
            </motion.div>
          )}

          {analyzing && (
            <motion.div key="analyzing" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center justify-center py-12 text-center">
              <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }} className="mb-5"><Loader2 size={40} className="text-purple-400" /></motion.div>
              <p className="text-white font-bold text-base mb-1">Analyzing your profile...</p>
              <p className="text-slate-400 text-xs mb-6">Finding your perfect match 🎯</p>
              <div className="flex gap-1.5">{[0, 1, 2].map(i => (<motion.div key={i} animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.1, 0.8] }} transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }} className="w-2 h-2 rounded-full" style={{ background: "linear-gradient(135deg,#7c3aed,#ec4899)" }} />))}</div>
            </motion.div>
          )}

          {result && (
            <motion.div key="result" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
              <div className="flex items-center gap-2 mb-4"><Sparkles size={14} className="text-purple-400" /><p className="text-[10px] font-bold uppercase tracking-widest" style={{ color: "rgba(167,139,250,0.8)" }}>Your Recommendation, {firstName} 🎯</p></div>
              <div className="mb-4">
                <RecommendationCards result={result} onGetZenAlpha={finish} onNavigate={onClose} />
              </div>
              <button onClick={onClose} className="w-full py-3 rounded-xl font-semibold text-sm transition-colors" style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", color: "#94a3b8" }}>Skip for now</button>
              <button onClick={restart} className="w-full text-xs text-slate-500 hover:text-slate-300 transition-colors mt-3">← Retake survey</button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}
