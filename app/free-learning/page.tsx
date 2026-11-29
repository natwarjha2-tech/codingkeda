import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import FreeHub, { type HubTutorial } from "@/components/site/FreeHub";
import { getFreeLessons, getFreeCodingProblems } from "@/app/services/free-learning.service";
import { getPublicWeekly } from "@/app/services/weekly-public.service";
import { LANGUAGES } from "@/app/lib/tutorials";

export const metadata: Metadata = {
  title: "Free coding lessons for kids | CodingKida",
  description: "Watch free sample video lessons, read free tutorials, play coding puzzles and run code online. No payment needed.",
  alternates: { canonical: "/free-learning" },
};

/** All free things for students, organised in tabs with a subject filter (see FreeHub). */
async function Hub() {
  await connection();
  const [lessons, problems, weekly] = await Promise.all([
    getFreeLessons(),
    getFreeCodingProblems(),
    getPublicWeekly().catch(() => null),
  ]);
  const tutorials: HubTutorial[] = LANGUAGES.map((l) => ({
    id: l.id, name: l.name, emoji: l.emoji, tagline: l.tagline, color: l.color,
    topics: l.topics.map((t) => ({ slug: t.slug, title: t.title, emoji: t.emoji, summary: t.summary })),
  }));
  return <FreeHub lessons={lessons} problems={problems} tutorials={tutorials} weeklyTitle={weekly?.exercise?.title ?? null} />;
}

export default function FreeLearningPage() {
  return (
    <KidsPage>
      <PageHeader
        badge="🆓 100% free · no payment"
        title={<>Start learning <span className="text-[#22C55E]">free</span> 🎈</>}
        text="Videos, coding questions, tutorials, puzzles and a real code playground. Pick a tab and a subject. Sign in only when you want to save your work."
        tint="from-[#DCFCE7] via-[#FFFBF5] to-[#E0F2FE]"
      />
      <Suspense fallback={<div className="max-w-6xl mx-auto px-5 py-12"><div className="h-64 rounded-[28px] bg-[#F3F0FF] animate-pulse" /></div>}>
        <Hub />
      </Suspense>
    </KidsPage>
  );
}
