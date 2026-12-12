"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Sparkles } from "lucide-react";
import RecommendationCards from "@/components/survey/RecommendationCards";
import { clearSurveyResult, readSurveyResult } from "@/app/lib/survey/storage";
import type { SurveyResult } from "@/app/lib/survey/types";

const goToSurvey = (router: ReturnType<typeof useRouter>) => {
  router.replace("/");
  setTimeout(() => document.getElementById("survey")?.scrollIntoView({ behavior: "smooth" }), 400);
};

export default function RecommendationPage() {
  const router = useRouter();
  const [result, setResult] = useState<SurveyResult | null>(null);

  useEffect(() => {
    const saved = readSurveyResult();
    if (saved) setResult(saved);
    else goToSurvey(router); // no survey result: back to the home page survey
  }, [router]);

  if (!result) return null;

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden"
      style={{ background: "linear-gradient(135deg,#0a0118 0%,#0d0221 60%,#0f0f1a 100%)" }}>

      {/* Blobs */}
      <div className="absolute top-[-20%] left-[-10%] w-125 h-125 rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle,rgba(124,58,237,0.12) 0%,transparent 70%)", filter: "blur(60px)" }} />
      <div className="absolute bottom-[-20%] right-[-10%] w-100 h-100 rounded-full pointer-events-none"
        style={{ background: "radial-gradient(circle,rgba(236,72,153,0.08) 0%,transparent 70%)", filter: "blur(60px)" }} />

      <motion.div
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="w-full max-w-md relative z-10"
      >
        <div className="flex items-center gap-2 mb-6">
          <Sparkles size={16} className="text-purple-400" />
          <p className="text-[10px] font-bold uppercase tracking-widest"
            style={{ color: "rgba(167,139,250,0.8)" }}>
            Your Personalized Recommendation 🎯
          </p>
        </div>

        <div className="mb-5">
          <RecommendationCards result={result} />
        </div>

        <p className="text-center text-slate-600 text-xs">
          Not the right fit?{" "}
          <button
            onClick={() => { clearSurveyResult(); goToSurvey(router); }}
            className="text-purple-400 hover:underline"
          >
            Retake the survey
          </button>
        </p>
      </motion.div>
    </main>
  );
}
