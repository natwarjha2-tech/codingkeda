import type { ReactNode } from "react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { kidsFont } from "@/app/lib/fonts";

/** Shared frame for the bright public pages: light navbar, soft background, footer with a "start free" band. */
export default function KidsPage({ children }: { children: ReactNode }) {
  return (
    <main className={`${kidsFont.className} ck-site min-h-screen text-[#1E1B4B]`}>
      <Navbar variant="light" />
      <div className="pt-16">{children}</div>
      <Footer cta />
    </main>
  );
}

/** Page header used at the top of each public page: soft colour mesh, dot grid, eyebrow, big title. */
export function PageHeader({ badge, title, text, tint }: {
  badge?: string; title: ReactNode; text?: ReactNode;
  /** Optional Tailwind gradient (e.g. "from-[#FEF3C7] via-[#FFFBF5] to-[#EDE9FE]") laid over the mesh. */
  tint?: string;
}) {
  return (
    <section className="ck-mesh relative overflow-hidden px-5 pt-14 pb-14 md:pt-20 md:pb-20">
      {tint && <div aria-hidden className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${tint} opacity-60`} />}
      <div aria-hidden className="ck-dots ck-fade-mask pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute -top-24 right-[8%] h-72 w-72 rounded-full bg-[#C4B5FD]/40 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 left-[6%] h-64 w-64 rounded-full bg-[#FDE68A]/50 blur-3xl" />
      <div className="relative mx-auto max-w-5xl text-center">
        {badge && <span className="ck-eyebrow">{badge}</span>}
        <h1 className="mt-5 text-4xl font-black leading-[1.08] text-[#1E1B4B] md:text-6xl">{title}</h1>
        {text && <p className="mx-auto mt-5 max-w-3xl text-lg leading-relaxed text-[#5B5F77] md:text-xl">{text}</p>}
      </div>
    </section>
  );
}
