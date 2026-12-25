import Link from "next/link";

/** Get the app + final call to action. */
export default function AppBand() {
  return (
    <section className="ck-reveal px-5 py-16 md:py-20">
      <div className="max-w-6xl mx-auto relative overflow-hidden rounded-[36px] bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#DB2777] px-8 py-12 md:px-14 md:py-16 text-white shadow-[0_40px_90px_-40px_rgba(124,58,237,0.9)]">
        <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-20 [filter:invert(1)]" />
        <div aria-hidden className="absolute -top-20 -right-16 w-72 h-72 rounded-full bg-white/10 blur-sm" />
        <div aria-hidden className="absolute -bottom-24 left-10 w-56 h-56 rounded-full bg-[#FFD84D]/25 blur-2xl" />
        <div className="relative grid grid-cols-1 md:grid-cols-3 gap-8 items-center">
          <div className="md:col-span-2">
            <p className="text-sm font-black uppercase tracking-[0.12em] text-white/75">Website · Phone app · Computer app</p>
            <h2 className="mt-2 text-3xl md:text-5xl font-black leading-tight">Ready to write your first program? 🎉</h2>
            <p className="mt-4 text-lg text-white/90">
              Get the CodingKida app on your phone or computer and start your first lesson today.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/download" data-codo="Learn on your phone or computer! 📱 Tap to get the app." className="ck-btn ck-btn-sun text-lg">
                ⬇ Download the app
              </Link>
              <Link href="/login?mode=signup" className="ck-btn ck-btn-glass text-lg">
                Create free account
              </Link>
            </div>
          </div>
          <div className="flex md:justify-end gap-3 text-6xl md:text-7xl select-none" aria-hidden>
            <span className="floating flex h-24 w-24 md:h-28 md:w-28 items-center justify-center rounded-[28px] bg-white/15 ring-1 ring-white/25 backdrop-blur">📱</span>
            <span className="floating [animation-delay:0.6s] flex h-24 w-24 md:h-28 md:w-28 items-center justify-center rounded-[28px] bg-white/15 ring-1 ring-white/25 backdrop-blur">💻</span>
          </div>
        </div>
      </div>
    </section>
  );
}
