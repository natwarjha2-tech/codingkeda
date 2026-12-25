"use client";
import { useState, useEffect, useRef } from "react";
import { PlayCircle, X } from "lucide-react";

/**
 * DemoVideo — "Watch Demo" section for the landing page.
 * Fetches presigned URL from /api/demo-video and plays in a modal overlay.
 * Shows nothing if no demo video is uploaded by super admin.
 */
export default function DemoVideo() {
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Fetch video URL when modal opens (not on page load — saves unnecessary API calls)
  const handleOpen = async () => {
    setIsOpen(true);
    if (videoUrl) return; // Already loaded
    setLoading(true);
    setError(false);
    try {
      const res = await fetch("/api/demo-video");
      const data = await res.json();
      if (data.success && data.url) {
        setVideoUrl(data.url);
      } else {
        setError(true);
      }
    } catch {
      setError(true);
    }
    setLoading(false);
  };

  const handleClose = () => {
    setIsOpen(false);
    if (videoRef.current) {
      videoRef.current.pause();
    }
  };

  // Close on Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") handleClose(); };
    if (isOpen) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen]);

  return (
    <>
      {/* The section with id="demo-video" so "Watch Demo" button scrolls here */}
      <section id="demo-video" className="ck-reveal relative overflow-hidden py-20 md:py-24 px-6 bg-gradient-to-br from-[#E0F2FE] via-[#F5F3FF] to-[#FFE4E6]">
        <div aria-hidden className="ck-dots ck-fade-mask pointer-events-none absolute inset-0" />
        <div className="relative max-w-5xl mx-auto text-center">
          <span className="ck-eyebrow">🎬 Platform demo</span>
          <h2 className="mt-4 text-3xl md:text-[2.75rem] font-black leading-[1.1] text-[#1E1B4B]">See how <span>Coding<span style={{color:"#ef4444"}}>K</span><span style={{color:"#f59e0b"}}>i</span><span style={{color:"#22c55e"}}>d</span>a</span> works</h2>
          <p className="mt-4 text-[#5B5F77] text-lg max-w-xl mx-auto">Watch a quick walkthrough: courses, quizzes, the AI helper and coding practice.</p>

          {/* A "video frame" preview: the whole frame opens the demo */}
          <button
            onClick={handleOpen}
            data-codo="Press play for a quick tour of CodingKida! 🎥"
            aria-label="Play the CodingKida demo video"
            className="group relative mx-auto mt-10 block w-full max-w-3xl overflow-hidden rounded-[28px] bg-gradient-to-br from-[#1E1B4B] via-[#3B0764] to-[#1E1B4B] p-2 text-left shadow-[0_40px_90px_-35px_rgba(76,29,149,0.8)] ring-1 ring-white/20 transition hover:-translate-y-1"
          >
            <div className="flex items-center gap-1.5 px-3 py-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#EF4444]" /><span className="h-2.5 w-2.5 rounded-full bg-[#FBBF24]" /><span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" />
              <span className="ml-3 truncate rounded-full bg-white/10 px-3 py-0.5 text-[11px] font-bold text-white/60">codingkida.com · demo</span>
            </div>
            <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-[20px] bg-[radial-gradient(80%_80%_at_50%_20%,#6D28D9_0%,#1E1B4B_70%)]">
              <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-30 [filter:invert(1)]" />
              <div aria-hidden className="pointer-events-none absolute inset-x-10 bottom-8 grid grid-cols-3 gap-3 opacity-80">
                {["🎬 Lessons", "🧠 Quizzes", "🤖 Codo AI"].map((t) => (
                  <span key={t} className="rounded-xl bg-white/10 px-3 py-2 text-center text-xs font-black text-white/85 ring-1 ring-white/15 backdrop-blur">{t}</span>
                ))}
              </div>
              <span className="relative flex h-20 w-20 md:h-24 md:w-24 items-center justify-center rounded-full bg-white text-[#6D28D9] shadow-[0_20px_50px_-10px_rgba(0,0,0,0.5)] transition-transform group-hover:scale-110">
                <PlayCircle size={46} />
                <span className="absolute inset-0 rounded-full border-2 border-white animate-ping opacity-30" />
              </span>
            </div>
          </button>
          <p className="text-[#6B7280] text-sm mt-5 font-semibold">Click to watch the demo (~15 min)</p>
        </div>
      </section>

      {/* Video Modal Overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 backdrop-blur-sm"
          onClick={(e) => { if (e.target === e.currentTarget) handleClose(); }}
        >
          <div className="relative w-full max-w-4xl mx-4">
            {/* Close button */}
            <button
              onClick={handleClose}
              className="absolute -top-10 right-0 text-white/70 hover:text-white transition-colors flex items-center gap-1 text-sm"
            >
              <X size={18} /> Close
            </button>

            {/* Video container */}
            <div className="rounded-2xl overflow-hidden bg-black aspect-video shadow-2xl">
              {loading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="w-8 h-8 border-3 border-purple-400 border-t-transparent rounded-full animate-spin" />
                </div>
              )}
              {error && (
                <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">
                  Demo video not available yet. Check back soon!
                </div>
              )}
              {videoUrl && (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  controls
                  autoPlay
                  className="w-full h-full object-contain"
                  controlsList="nodownload"
                >
                  Your browser does not support video playback.
                </video>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
