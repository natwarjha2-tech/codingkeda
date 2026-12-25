import Link from "next/link";

/** Two banners: live classes and the school demo. */
export default function LiveAndSchools() {
  return (
    <section className="ck-reveal px-5 py-10 md:py-14">
      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-7">
        <div className="group relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#F43F5E] via-[#EF4444] to-[#F97316] p-8 md:p-10 text-white shadow-[0_30px_70px_-35px_rgba(239,68,68,0.9)]">
          <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-20 [filter:invert(1)]" />
          <div aria-hidden className="absolute -top-16 -right-16 w-56 h-56 rounded-full bg-white/15 blur-sm transition-transform duration-700 group-hover:scale-110" />
          <div aria-hidden className="absolute bottom-6 right-8 hidden sm:block text-7xl opacity-90 select-none transition-transform duration-500 group-hover:-rotate-6">🧑‍🏫</div>
          <span className="relative inline-flex items-center gap-2 rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-black ring-1 ring-white/30 backdrop-blur">
            <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-white" /></span> LIVE
          </span>
          <h3 className="relative mt-5 max-w-md text-3xl md:text-4xl font-black leading-tight">Live classes with real teachers</h3>
          <p className="relative mt-3 max-w-md text-white/90 text-lg">Ask questions, code together and learn with other students.</p>
          <Link href="/live-classes" data-codo="Learn live with a real teacher! 🔴 Tap to see the next classes." className="ck-btn relative mt-7 bg-white text-[#C2410C] shadow-[0_4px_0_rgba(0,0,0,0.15)]">
            See upcoming classes →
          </Link>
        </div>
        <div className="group relative overflow-hidden rounded-[32px] bg-gradient-to-br from-[#0EA5E9] via-[#3B82F6] to-[#6366F1] p-8 md:p-10 text-white shadow-[0_30px_70px_-35px_rgba(59,130,246,0.9)]">
          <div aria-hidden className="ck-dots pointer-events-none absolute inset-0 opacity-20 [filter:invert(1)]" />
          <div aria-hidden className="absolute -bottom-16 -right-10 w-60 h-60 rounded-full bg-white/15 blur-sm transition-transform duration-700 group-hover:scale-110" />
          <div aria-hidden className="absolute bottom-6 right-8 hidden sm:block text-7xl opacity-90 select-none transition-transform duration-500 group-hover:rotate-6">🏫</div>
          <span className="relative inline-block rounded-full bg-white/20 px-3.5 py-1.5 text-sm font-black ring-1 ring-white/30 backdrop-blur">🏫 For schools</span>
          <h3 className="relative mt-5 max-w-md text-3xl md:text-4xl font-black leading-tight">Bring CodingKida to your school</h3>
          <p className="relative mt-3 max-w-md text-white/90 text-lg">Ready-made coding lessons, quizzes and progress reports for every class.</p>
          <Link href="/for-schools" className="ck-btn ck-btn-sun relative mt-7">
            Request a free demo →
          </Link>
        </div>
      </div>
    </section>
  );
}
