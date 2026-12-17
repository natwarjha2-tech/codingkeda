"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { apiCached } from "../api";
import { EmptyState, Loading, PageHeader } from "@/components/my/ui";
import ActivityCard, { achievementCard, activityWhen, type CardData } from "@/components/my/ActivityCard";

type A = {
  id: string; title: string; badgeType: string; courseTitle?: string; moduleTitle?: string; lessonTitle?: string;
  score?: number; rank?: number; studentName?: string; instructor?: string; earnedAt: string; card?: CardData | null;
};

/** Same list and the same card as the mobile app (quiz, weekly challenge and coding medals). */
export default function AchievementsPage() {
  const [list, setList] = useState<A[] | null>(null);
  useEffect(() => { apiCached("/api/achievements?include=coding", (d) => setList(d.achievements || [])).catch(() => setList([])); }, []);

  return (
    <div className="pt-2">
      <PageHeader icon="🏆" title="My Achievements" sub="Celebrate what you've earned and keep leveling up." back="/my/dashboard"
        right={list && <span className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-sm font-bold text-amber-300">🏆 {list.length} Badge{list.length !== 1 ? "s" : ""} Earned</span>} />
      {!list ? <Loading /> : list.length === 0 ? (
        <EmptyState icon="🏆" title="Your trophy shelf is empty" text="Score 60% or more in quizzes and solve coding exercises to earn medals!"
          action={<Link href="/my/courses" className="rounded-xl bg-gradient-to-r from-purple-500 to-indigo-500 px-5 py-2.5 text-sm font-bold">Start Learning →</Link>} />
      ) : (
        <div className="grid gap-x-4 lg:grid-cols-2 2xl:grid-cols-3">
          {list.map((a) => (
            <ActivityCard key={a.id} card={achievementCard(a)} when={`Earned on ${activityWhen(a.earnedAt, false)}`} />
          ))}
        </div>
      )}
    </div>
  );
}
