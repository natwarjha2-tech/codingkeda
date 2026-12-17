"use client";
/**
 * Model D "game sticker" card — the ONE look for everything a student earned or did
 * (coins, Code Arena, achievements, My Report, CK Mall). Same design and colours as the
 * mobile app (src/components/common/ActivityCard.tsx) and the desktop app (activity-card.js).
 * The card data comes from the server: app/lib/activity-card.ts.
 */
import type { ReactNode } from "react";
import type { ActivityCard as CardData, ActivityKind } from "@/app/lib/activity-card";
import { medalIcon } from "@/app/lib/medals";

export type { CardData };

const KIND: Record<ActivityKind, { avatar: string; border: string; tagBg: string; tagText: string }> = {
  exercise: { avatar: "#047857", border: "#10b981", tagBg: "rgba(16,185,129,0.2)", tagText: "#6ee7b7" },
  arena: { avatar: "#9d174d", border: "#ec4899", tagBg: "rgba(236,72,153,0.2)", tagText: "#f9a8d4" },
  quiz: { avatar: "#1e40af", border: "#3b82f6", tagBg: "rgba(59,130,246,0.2)", tagText: "#93c5fd" },
  weekly: { avatar: "#92400e", border: "#f59e0b", tagBg: "rgba(245,158,11,0.2)", tagText: "#fcd34d" },
  referral: { avatar: "#5b21b6", border: "#8b5cf6", tagBg: "rgba(139,92,246,0.2)", tagText: "#c4b5fd" },
  mall: { avatar: "#334155", border: "#64748b", tagBg: "rgba(100,116,139,0.25)", tagText: "#cbd5e1" },
  reward: { avatar: "#78350f", border: "#fbbf24", tagBg: "rgba(251,191,36,0.18)", tagText: "#fde68a" },
};

/** "17 Dec 2026, 3:16 PM" (or just the date). Same text as the apps. */
export function activityWhen(iso: string | Date | null | undefined, withTime = true): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
  return withTime ? `${date}, ${d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}` : date;
}

type Place = { courseTitle?: string | null; moduleTitle?: string | null; lessonTitle?: string | null };
const pathOf = (p: Place) =>
  [{ icon: "📚", label: p.courseTitle ?? "" }, { icon: "📦", label: p.moduleTitle ?? "" }, { icon: "🎬", label: p.lessonTitle ?? "" }].filter((s) => s.label.trim());

/** A coin transaction as a card (server `card`, or a simple one from an older response). */
export function coinCard(t: Place & { type: string; coins: number; reason?: string | null; card?: CardData | null }): CardData {
  if (t.card) return t.card;
  const spent = t.type === "SPENT";
  return {
    kind: spent ? "mall" : "reward", icon: spent ? "🛍️" : "🪙", title: t.reason || (spent ? "Coins used" : "Coins earned"),
    tag: spent ? "CK MALL" : "REWARD", path: pathOf(t), details: [], coins: spent ? -Math.abs(t.coins) : Math.abs(t.coins),
  };
}

/** An achievement as a card (server `card`, or a simple one from an older response). */
export function achievementCard(a: Place & {
  title: string; badgeType: string; rank?: number | null; score?: number; studentName?: string; instructor?: string; card?: CardData | null;
}): CardData {
  if (a.card) return a.card;
  return {
    kind: a.badgeType.startsWith("weekly-") ? "weekly" : a.badgeType.startsWith("exercise-") ? "exercise" : "quiz",
    icon: medalIcon(a.badgeType),
    title: a.title, tag: a.rank ? `RANK #${a.rank}` : "", path: pathOf(a),
    details: [
      { label: "Awarded to", value: a.studentName ?? "" },
      { label: "Instructor", value: a.instructor ?? "" },
      { label: "Quiz score", value: a.score ? `${a.score}%` : "" },
    ].filter((d) => d.value),
    coins: 0,
  };
}

export default function ActivityCard({ card, when, onClick, footer }: {
  card: CardData;
  when?: string;
  /** Makes the card clickable (e.g. practise a solved problem again). */
  onClick?: () => void;
  footer?: ReactNode;
}) {
  const c = KIND[card.kind] ?? KIND.reward;
  const sticker = card.coins > 0 ? `+${card.coins} 🪙` : card.coins < 0 ? `−${Math.abs(card.coins)} 🪙` : "";
  const details = card.details ?? [];
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={onClick ? (e) => { if (e.key === "Enter") onClick(); } : undefined}
      className={`relative mt-3 rounded-[22px] border-2 border-white/[0.06] bg-[#191c33] p-4 pt-[18px] text-white ${onClick ? "cursor-pointer transition hover:border-violet-400/40" : ""}`}
    >
      {sticker && (
        <span className={`absolute -top-2.5 right-3 z-10 rotate-[4deg] rounded-[14px] px-3 py-1.5 text-sm font-black shadow-lg ${card.coins < 0 ? "bg-slate-600 text-slate-100" : "bg-amber-400 text-[#3b2300] shadow-amber-500/40"}`}>
          {sticker}
        </span>
      )}
      <div className="flex items-center gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[18px] border-2 text-3xl" style={{ background: c.avatar, borderColor: c.border }}>{card.icon}</div>
        <div className="min-w-0 flex-1">
          <div className={`line-clamp-2 text-base font-black leading-snug ${sticker ? "pr-16" : ""}`}>{card.title}</div>
          {card.tag && <span className="mt-1.5 inline-block max-w-full truncate rounded-lg px-2 py-0.5 text-[10.5px] font-black tracking-wide" style={{ background: c.tagBg, color: c.tagText }}>{card.tag}</span>}
        </div>
      </div>
      {card.path.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-x-1.5 rounded-2xl bg-white/[0.05] px-2.5 py-2 text-[12.5px] font-bold text-slate-300">
          {card.path.map((s, i) => (
            <span key={`${i}-${s.label}`}>{i > 0 && <span className="mr-1.5 font-black text-slate-500">›</span>}{s.icon} {s.label}</span>
          ))}
        </div>
      )}
      {details.length > 0 && (
        <div className="mt-2 space-y-0.5 px-0.5 text-xs text-slate-400">
          {details.map((d) => <div key={d.label} className="truncate">{d.label}: <b className="text-white">{d.value}</b></div>)}
        </div>
      )}
      {(footer || when || onClick) && (
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            {footer}
            {onClick && <span className="text-[11.5px] font-black text-emerald-400">▶ Practise</span>}
          </div>
          {when && <span className="shrink-0 text-[11.5px] font-semibold text-slate-400">{when}</span>}
        </div>
      )}
    </div>
  );
}
