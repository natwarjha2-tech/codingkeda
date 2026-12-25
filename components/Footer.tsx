import Image from "next/image";
import Link from "next/link";

const socialLinks = [
  { label: "YouTube", href: "https://youtube.com/@codingkida4u?si=j2TyDfmXcw201zEe", svg: <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.75 15.5v-7l6.5 3.5-6.5 3.5z"/></svg> },
  { label: "Instagram", href: "https://www.instagram.com/codingkida4u", svg: <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M12 2.2c3.2 0 3.6 0 4.9.1 3.3.1 4.8 1.7 4.9 4.9.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 3.2-1.7 4.8-4.9 4.9-1.3.1-1.6.1-4.9.1s-3.6 0-4.8-.1c-3.3-.1-4.8-1.7-4.9-4.9C2.2 15.6 2.2 15.3 2.2 12s0-3.6.1-4.8C2.4 3.9 4 2.3 7.2 2.3c1.2-.1 1.6-.1 4.8-.1zm0-2.2C8.7 0 8.3 0 7.1.1 2.7.3.3 2.7.1 7.1 0 8.3 0 8.7 0 12s0 3.7.1 4.9C.3 21.3 2.7 23.7 7.1 23.9 8.3 24 8.7 24 12 24s3.7 0 4.9-.1c4.4-.2 6.8-2.6 7-7 .1-1.2.1-1.6.1-4.9s0-3.7-.1-4.9C23.7 2.7 21.3.3 16.9.1 15.7 0 15.3 0 12 0zm0 5.8a6.2 6.2 0 1 0 0 12.4A6.2 6.2 0 0 0 12 5.8zm0 10.2a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm6.4-11.8a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z"/></svg> },
  { label: "X", href: "https://x.com/CodingKida4U", svg: <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M18.9 1h3.7l-8 9.1L24 23h-7.4l-5.8-7.5L4.5 23H.8l8.6-9.8L0 1h7.6l5.2 6.8L18.9 1zm-1.3 19.8h2L6.5 3.2H4.3l13.3 17.6z"/></svg> },
];

const COLUMNS: { title: string; links: [string, string][] }[] = [
  { title: "Learn", links: [["All courses", "/courses"], ["Free learning", "/free-learning"], ["Live classes", "/live-classes"], ["Free tutorials", "/learn"], ["Code playground", "/playground"], ["Weekly challenge", "/weekly-challenge"], ["Pricing", "/pricing"]] },
  { title: "CodingKida", links: [["About us", "/about"], ["For schools", "/for-schools"], ["For parents", "/#parents"], ["Parent controls", "/parent/controls"], ["Verify a certificate", "/verify"], ["Download the app", "/download"]] },
  { title: "Help", links: [["FAQ", "/faq"], ["Support", "/support"], ["Contact us", "/contact"], ["Privacy Policy", "/privacy"], ["Terms of Service", "/terms"], ["Refund Policy", "/refund-policy"], ["Delete account", "/delete-account"]] },
];

const TRUST = ["🛡️ Parent-verified profiles", "🔒 Secure payments by Razorpay", "📱 Phone + 💻 computer apps", "🇮🇳 Made in India"];

/**
 * Site footer (same links as before). `cta` adds the "start free" band above it —
 * used by the public website pages only.
 */
export default function Footer({ cta = false }: { cta?: boolean } = {}) {
  return (
    <footer className="relative overflow-hidden bg-[#0B0A1A] text-slate-300">
      {/* soft glow */}
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[60rem] -translate-x-1/2 rounded-full bg-[#7C3AED]/25 blur-3xl" />

      {cta && (
        <div className="relative px-5 pt-14">
          <div className="mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#DB2777] p-8 md:p-12 shadow-[0_30px_80px_-30px_rgba(124,58,237,0.8)]">
            <div className="grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
              <div>
                <p className="text-sm font-black uppercase tracking-[0.12em] text-white/75">Free to start · Class 1–12</p>
                <h2 className="mt-2 text-3xl font-black leading-tight text-white md:text-4xl">Start your coding journey today 🚀</h2>
                <p className="mt-3 max-w-xl text-lg text-white/85">Free videos, puzzles and a code playground, with no payment needed. Unlock full courses when you are ready.</p>
              </div>
              <div className="flex flex-wrap gap-3 md:justify-end">
                <Link href="/free-learning" className="ck-btn ck-btn-sun text-lg">Start free →</Link>
                <Link href="/download" className="ck-btn ck-btn-glass text-lg">⬇ Get the app</Link>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="relative mx-auto max-w-7xl px-6 pt-14 pb-8">
        <div className="grid grid-cols-2 gap-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2 text-xl font-extrabold text-white">
              <Image src="/logo.jpg" alt="CodingKida" width={36} height={36} className="rounded-lg" />
              <span>Coding<span style={{color:"#ef4444"}}>K</span><span style={{color:"#f59e0b"}}>i</span><span style={{color:"#22c55e"}}>d</span>a</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-slate-400">
              Learn Today, Build Tomorrow. Build the Future. Coding, AI and problem solving for school students in Class 1 to 12.
            </p>
            <div className="mt-5 flex gap-2.5">
              {socialLinks.map((s) => (
                <a key={s.label} href={s.href} aria-label={s.label} target="_blank" rel="noopener noreferrer"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/5 text-slate-300 ring-1 ring-white/10 transition hover:bg-[#7C3AED] hover:text-white hover:ring-[#7C3AED]">
                  {s.svg}
                </a>
              ))}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h5 className="mb-4 text-xs font-black uppercase tracking-[0.12em] text-white">{col.title}</h5>
              <ul className="space-y-2.5">
                {col.links.map(([label, href]) => (
                  <li key={label}>
                    <Link href={href} className="text-sm text-slate-400 transition-colors hover:text-white">{label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-wrap items-center justify-center gap-2.5">
          {TRUST.map((t) => (
            <span key={t} className="rounded-full bg-white/5 px-3.5 py-1.5 text-xs font-bold text-slate-300 ring-1 ring-white/10">{t}</span>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 md:flex-row">
          <span>© {new Date().getFullYear()} CodingKida (www.codingkida.com). All rights reserved. Made with ❤️ in India.</span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-white">Privacy</Link>
            <Link href="/terms" className="hover:text-white">Terms</Link>
            <Link href="/refund-policy" className="hover:text-white">Refunds</Link>
          </span>
        </div>
      </div>
    </footer>
  );
}
