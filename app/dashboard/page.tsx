"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Zap, Lock } from "lucide-react";
import Navbar from "@/components/Navbar";
import ProfileVerification from "@/components/ProfileVerification";
import { getToken } from "@/services/auth";
import SearchBar from "@/components/SearchBar";
import { useAuthRedirect } from "@/hooks/useAuthRedirect";
import MobileBackButton from "@/components/MobileBackButton";
import StudentHub from "@/components/site/StudentHub";
import { ZenAlphaCard, CourseRecCards } from "@/components/survey/RecommendationCards";
import { readSurveyResult } from "@/app/lib/survey/storage";
import type { SurveyResult } from "@/app/lib/survey/types";

const PREMIUM_FEATURES = [
  { title: "Advanced Projects", desc: "Real-world builds" },
  { title: "AI Labs",           desc: "Hands-on AI experiments" },
  { title: "Mentor Access",     desc: "1-on-1 guidance sessions" },
];

export default function Dashboard() {
  const router = useRouter();
  const triggerLogin = useAuthRedirect();
  const [result, setResult] = useState<SurveyResult | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!getToken()) {
      triggerLogin();
      return;
    }
    setResult(readSurveyResult());
    setReady(true);
  }, [router]);

  if (!ready) return null;

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#0f0f1a] px-6 py-10 pt-24">
        <div className="max-w-4xl mx-auto">
          <MobileBackButton />

          {/* Stays until the profile / parent is verified */}
          <ProfileVerification variant="banner" />

          {/* Access, progress, live classes, app, next step, support */}
          <StudentHub />

          {/* Header */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4 }} className="mb-10">
            <h1 className="text-3xl font-extrabold text-white mb-1">
              {result ? "Welcome back 👋" : "Start Your Coding Journey 🚀"}
            </h1>
            <p className="text-slate-400 text-sm mb-5">
              {result
                ? "Your recommendation is highlighted below."
                : "Choose a course that fits you best."}
            </p>
          </motion.div>

          {/* ZenAlpha (Class 1-5) and the courses recommended by the survey */}
          <div className="grid md:grid-cols-2 gap-6 mb-10">
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <ZenAlphaCard highlight={result?.recommendation.kind === "package"} />
            </motion.div>
            {result?.recommendation.kind === "courses" && (
              <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}>
                <p className="text-[10px] font-bold uppercase tracking-widest mb-3" style={{ color: "rgba(167,139,250,0.8)" }}>✦ Recommended for You</p>
                <CourseRecCards result={result} />
              </motion.div>
            )}
          </div>

          {/* Premium locked features */}
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35 }}
            className="rounded-2xl p-6 border border-white/8"
            style={{ background: "rgba(124,58,237,0.06)" }}>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-bold flex items-center gap-2">
                <Zap size={16} className="text-yellow-400" /> Upgrade to Pro
              </h3>
              <span className="text-[10px] font-bold uppercase tracking-widest text-yellow-400 bg-yellow-400/10 px-2 py-1 rounded-full">
                Coming Soon
              </span>
            </div>
            <div className="grid md:grid-cols-3 gap-3">
              {PREMIUM_FEATURES.map((f, i) => (
                <div key={i} className="bg-white/3 border border-white/6 rounded-xl p-4 opacity-60">
                  <div className="flex items-center gap-2 mb-1">
                    <Lock size={13} className="text-slate-500" />
                    <p className="font-semibold text-sm text-slate-300">{f.title}</p>
                  </div>
                  <p className="text-slate-600 text-xs">{f.desc}</p>
                </div>
              ))}
            </div>
            <p className="text-slate-500 text-xs mt-4 text-center">
              Premium features coming soon. Keep learning to unlock them! 🚀
            </p>
          </motion.div>

        </div>
      </main>
    </>
  );
}
