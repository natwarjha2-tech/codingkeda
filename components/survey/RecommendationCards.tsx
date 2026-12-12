"use client";
import Link from "next/link";
import { Check, ArrowRight } from "lucide-react";
import { COURSE_KEY_LABELS, ZENALPHA_CARD } from "@/app/lib/survey/questions";
import type { CourseKey, SurveyResult } from "@/app/lib/survey/types";
import { PLAN_LIST_PRICE, PLAN_OFF_PERCENT, PLAN_PRICE, ACCESS_DAYS, rupees } from "@/app/lib/pricing";

const CTA_STYLE = { background: "linear-gradient(135deg,#7c3aed,#ec4899)", boxShadow: "0 4px 16px rgba(124,58,237,0.35)" };
const CARD_STYLE = {
  background: "linear-gradient(135deg,rgba(124,58,237,0.18),rgba(236,72,153,0.08))",
  border: "1px solid rgba(124,58,237,0.3)",
};

function courseFor(result: SurveyResult, key: CourseKey) {
  const real = result.courses.find((c) => c.key === key);
  const label = COURSE_KEY_LABELS[key];
  return {
    key,
    emoji: label.emoji,
    title: real?.title ?? label.title,
    desc: real?.subtitle || label.desc,
    href: real ? `/courses/${encodeURIComponent(real.id)}` : "/courses",
  };
}

/** ZenAlpha plan card (Class 1-5). Used by the survey, /recommendation and /dashboard. */
export function ZenAlphaCard({ onGet, highlight }: { onGet?: () => void; highlight?: boolean }) {
  return (
    <div className="rounded-2xl p-5" style={{ ...CARD_STYLE, boxShadow: highlight ? "0 0 30px rgba(99,102,241,0.35)" : "none" }}>
      <div className="flex items-center gap-3 mb-3">
        <span className="text-3xl">{ZENALPHA_CARD.emoji}</span>
        <div className="flex-1">
          <h3 className="text-xl font-extrabold text-white">{ZENALPHA_CARD.name}</h3>
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full" style={{ background: "rgba(124,58,237,0.25)", color: "#c4b5fd" }}>
            {ZENALPHA_CARD.tag}
          </span>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold text-white">{rupees(PLAN_PRICE)}</p>
          <p className="text-xs text-slate-500 line-through">{rupees(PLAN_LIST_PRICE)}</p>
          <span className="text-[10px] font-bold text-green-400">{PLAN_OFF_PERCENT}% OFF</span>
        </div>
      </div>
      <p className="text-slate-300 text-sm mb-4">{ZENALPHA_CARD.desc}</p>
      <ul className="space-y-1.5 mb-5">
        {[...ZENALPHA_CARD.subjects, `${Math.round(ACCESS_DAYS / 30)} months access`].map((f) => (
          <li key={f} className="flex items-center gap-2 text-xs text-slate-300">
            <span className="w-4 h-4 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(124,58,237,0.3)" }}>
              <Check size={8} strokeWidth={3} className="text-purple-300" />
            </span>
            {f}
          </li>
        ))}
      </ul>
      {onGet ? (
        <button onClick={onGet} className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-white text-sm" style={CTA_STYLE}>
          Get {ZENALPHA_CARD.name} · {rupees(PLAN_PRICE)} <ArrowRight size={14} />
        </button>
      ) : (
        <Link href={ZENALPHA_CARD.ctaHref} className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-white text-sm" style={CTA_STYLE}>
          Get {ZENALPHA_CARD.name} · {rupees(PLAN_PRICE)} <ArrowRight size={14} />
        </Link>
      )}
    </div>
  );
}

/** Course cards for Class 6-12: "start here" cards, then smaller "next step" links. */
export function CourseRecCards({ result, onNavigate }: { result: SurveyResult; onNavigate?: () => void }) {
  const rec = result.recommendation;
  if (rec.kind !== "courses") return null;
  const primary = rec.primary.map((k) => courseFor(result, k));
  const later = rec.later.map((k) => courseFor(result, k));
  return (
    <div className="flex flex-col gap-3">
      {primary.map((c) => (
        <div key={c.key} className="rounded-2xl p-4" style={CARD_STYLE}>
          <div className="flex items-center gap-3 mb-3">
            <span className="text-2xl">{c.emoji}</span>
            <div className="min-w-0">
              <h3 className="text-base font-extrabold text-white leading-tight">{c.title}</h3>
              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{c.desc}</p>
            </div>
          </div>
          <Link href={c.href} onClick={onNavigate} className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-bold text-white text-sm" style={CTA_STYLE}>
            View course <ArrowRight size={14} />
          </Link>
        </div>
      ))}
      {later.length > 0 && (
        <div className="rounded-xl p-3 border border-white/10">
          <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">Next step</p>
          {later.map((c) => (
            <Link key={c.key} href={c.href} onClick={onNavigate} className="flex items-center gap-2 text-sm text-slate-300 hover:text-white py-1">
              <span>{c.emoji}</span>
              <span className="flex-1">{c.title}</span>
              <ArrowRight size={12} />
            </Link>
          ))}
        </div>
      )}
      <Link href="/courses" onClick={onNavigate} className="text-center text-xs text-purple-400 hover:underline">
        See all courses
      </Link>
    </div>
  );
}

/** Picks the right cards for a stored/received result. */
export default function RecommendationCards({
  result,
  onGetZenAlpha,
  onNavigate,
}: {
  result: SurveyResult;
  onGetZenAlpha?: () => void;
  onNavigate?: () => void;
}) {
  return result.recommendation.kind === "package" ? (
    <ZenAlphaCard onGet={onGetZenAlpha} highlight />
  ) : (
    <CourseRecCards result={result} onNavigate={onNavigate} />
  );
}
