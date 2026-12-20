"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { BarChart3, Bookmark, BookOpen, Terminal, Download, Globe, Gift, GraduationCap, Home, Info, Receipt, Star, Store, LogOut, Menu, Moon, RefreshCw, Sun, Trophy, User, Video, X, Zap } from "lucide-react";
import { CoinsModal, LeaderboardModal, NotificationBell } from "@/components/my/Panels";
import { clearLocalSession, getToken, isGuestSession, logoutUser } from "@/services/auth";
import { apiCached, cacheClearUser, cacheDetectUserChange, cachePrefetchAll, cacheSet, tokenTag } from "./api";
import { MyContext, type MyUser } from "./MyContext";
import { useLearningTime } from "./useLearningTime";
import { applyThemeClass, setThemeMode, useThemeMode } from "./theme-mode";
import "./theme.css";
import { kidsFont } from "@/app/lib/fonts";

/**
 * Logged-in student area (/my/*). Mirrors the desktop app: left sidebar,
 * top bar with coins + profile. Dark "Purple night" (default) or Light, switched with
 * the round 🌙/☀️ button in the top bar, same colours as the mobile app (see theme-mode.ts / theme.css). Anyone without a login is
 * sent to /login and returned here afterwards.
 */
/** Each item has its own colour (icon tile + active glow) so kids can find pages by colour. */
const NAV_GROUPS = [
  {
    title: "Learn",
    emoji: "🚀",
    items: [
      { href: "/my/dashboard", label: "Dashboard", icon: Home, color: "#8b5cf6" },
      { href: "/my/courses", label: "Courses", icon: BookOpen, color: "#3b82f6" },
      { href: "/my/code", label: "Code Editor", icon: Terminal, color: "#10b981" },
      { href: "/my/live", label: "Live Classes", icon: Video, color: "#ef4444" },
    ],
  },
  {
    title: "My Learning",
    emoji: "🎒",
    items: [
      { href: "/my/report", label: "My Report", icon: BarChart3, color: "#f59e0b" },
      { href: "/my/progress", label: "Student Progress", icon: GraduationCap, color: "#06b6d4" },
      { href: "/my/downloads", label: "Downloads", icon: Download, color: "#22c55e" },
      // Same logo as the mobile app's Watchlist (📺)
      { href: "/my/watchlist", label: "Watchlist", icon: Bookmark, emoji: "📺", color: "#a855f7" },
    ],
  },
];

/** Pages a guest can't use (they need a real account): hidden from the sidebar. */
const GUEST_HIDDEN = new Set(["/my/live"]);

export default function MyLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<MyUser | null>(null);
  const [coins, setCoins] = useState(0);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState<null | "coins" | "board">(null);
  const [drop, setDrop] = useState<string | null>(null);
  const [xp, setXp] = useState<{ level: number; title: string; xp: number; progressPct: number } | null>(null);
  // Guest (try-a-free-lesson) session: leaving the classroom deletes everything.
  const [guest, setGuest] = useState(false);
  const [leaveTo, setLeaveTo] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const leavingRef = useRef(false);

  const refreshCoins = useCallback(() => {
    // After a reward the coins entry was just invalidated, so this fetches fresh.
    apiCached("/api/coins", (d) => setCoins(Number(d?.totalCoins) || 0)).catch(() => {});
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace(`/login?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      return;
    }
    setGuest(isGuestSession(token));
    let prefetched = false;
    // Cached profile → classroom opens instantly; the fresh copy follows silently.
    apiCached("/api/student", (d) => {
      const s = d?.student;
      if (!s?.id) return;
      const u = { id: s.id, name: s.studentName || s.name || "Learner", email: s.email || "" };
      setUser(u);
      // Remembered for offline Downloads + as the cache owner (tied to this login token).
      try { localStorage.setItem("ck_my_user", JSON.stringify({ ...u, t: tokenTag(token) })); } catch { /* ignore */ }
      cacheDetectUserChange(u.id);
      setReady(true);
      if (!prefetched) {
        prefetched = true;
        // The profile is only stored once the owner is known — store it now, then warm every screen.
        cacheSet("/api/student", d);
        refreshCoins();
        cachePrefetchAll();
      }
    }).catch(() => {
      // Offline / server unreachable: fall back to the last signed-in student on this device.
      try { const u = JSON.parse(localStorage.getItem("ck_my_user") || "null"); if (u?.id) setUser(u); } catch { /* ignore */ }
      setReady(true);
    });
  }, [router, refreshCoins]);

  useEffect(() => { setOpen(false); setMenu(false); setDrop(null); }, [pathname]);
  useEffect(() => { if (user?.id) apiCached("/api/xp", (d) => { if (d?.xp) setXp(d.xp); }).catch(() => {}); }, [user?.id, pathname]);

  // Refresh button (desktop refreshAllData): clear this student's cache, then reload fresh.
  const refreshAll = () => { cacheClearUser(); window.location.reload(); };
  useLearningTime(user?.id || "", pathname);

  // ── Guest: ask before leaving the classroom; "yes" deletes the guest account ──
  const endGuest = useCallback(async (to: string) => {
    leavingRef.current = true;
    setLeaving(true);
    const token = getToken();
    try {
      await fetch("/api/guest/end", { method: "POST", keepalive: true, headers: { Authorization: `Bearer ${token}` } });
    } catch { /* the daily cleanup removes it anyway */ }
    cacheClearUser();
    clearLocalSession();
    window.location.href = to;
  }, []);

  useEffect(() => {
    if (!guest) return;
    // Any link that goes outside /my (website pages, other sites) asks first.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, window.location.href);
      if (url.protocol !== "http:" && url.protocol !== "https:") return; // mailto:, tel:, whatsapp
      if (url.origin === window.location.origin && (url.pathname === "/my" || url.pathname.startsWith("/my/"))) return;
      e.preventDefault();
      e.stopPropagation();
      setLeaveTo(url.origin === window.location.origin ? url.pathname + url.search + url.hash : url.href);
    };
    // Closing the tab / typing another address: the browser shows its own "Leave site?" box.
    const onUnload = (e: BeforeUnloadEvent) => {
      if (leavingRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("beforeunload", onUnload);
    };
  }, [guest]);

  const logout = () => {
    if (guest) { setMenu(false); setLeaveTo("/"); return; }
    cacheClearUser();
    logoutUser();
    localStorage.removeItem("ck_token");
    localStorage.removeItem("user");
    localStorage.removeItem("userEmail");
    localStorage.removeItem("ck_my_user");
    router.replace("/login");
  };

  // Light / Dark (same as the mobile app). Light uses the bright "Sunny Classroom" bar + sidebar.
  const mode = useThemeMode();
  const L = mode === "light";
  useEffect(() => { applyThemeClass(mode); }, [mode]);
  // Leaving My Classroom: the website pages keep their own look.
  useEffect(() => () => applyThemeClass(null), []);

  if (!ready) {
    return L
      ? <div className={`${kidsFont.className} flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F4F1FE] font-bold text-[#6D28D9]`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/codo.jpg" alt="" className="h-16 w-16 animate-bounce rounded-2xl object-cover ring-4 ring-white shadow-lg" />
          Getting your classroom ready…
        </div>
      : <div className={`${kidsFont.className} min-h-screen bg-[#0f0f1a] flex items-center justify-center text-white/60 font-semibold`}>Loading your classroom…</div>;
  }

  const initial = (user?.name || "?").trim().charAt(0).toUpperCase();

  const sidebar = (
    <aside className={`ck-keep flex h-full w-60 flex-col ${L ? "border-r-2 border-[#EDE9FE] bg-white" : "border-r border-white/[0.07] bg-[#1a1a2e]"}`}>
      <Link href="/my/dashboard" className={`group flex items-center gap-2.5 px-5 py-5 text-[1.15rem] font-extrabold ${L ? "border-b-2 border-[#F5F3FF] font-black text-[#1E1B4B]" : "border-b border-white/[0.07] text-white"}`}>
        {/* CodingKida logo (same image as the About page) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.jpg" alt="CodingKida" className={`h-9 w-9 shrink-0 rounded-xl object-cover transition group-hover:rotate-6 group-hover:scale-110 ${L ? "ring-2 ring-[#EDE9FE]" : "ring-1 ring-white/15 shadow-[0_4px_14px_rgba(168,85,247,0.35)]"}`} />
        <span>Coding<span className={L ? "text-[#F59E0B]" : "bg-gradient-to-r from-amber-300 to-pink-400 bg-clip-text text-transparent"}>Kida</span></span>
      </Link>
      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((g, gi) => (
          <div key={g.title} className={gi ? "mt-5" : ""}>
            <div className={`mb-2 flex items-center gap-1.5 px-3 text-[10px] font-extrabold uppercase tracking-[0.15em] ${L ? "font-black text-[#9CA3AF]" : "text-slate-500"}`}>
              <span>{g.emoji}</span>{g.title}
            </div>
            <div className="space-y-1">
              {g.items.filter((n) => !(guest && GUEST_HIDDEN.has(n.href))).map((n) => {
                const active = pathname === n.href || (n.href.startsWith("/my/") && pathname.startsWith(n.href));
                const Icon = n.icon;
                return (
                  <Link key={n.href} href={n.href}
                    className={`group relative flex items-center gap-3 rounded-2xl px-2.5 py-2 text-[0.92rem] font-bold transition-all duration-200 ${L
                      ? active ? "font-black text-[#1E1B4B]" : "text-[#4B5563] hover:translate-x-1 hover:bg-[#F5F3FF] hover:text-[#1E1B4B]"
                      : active ? "text-white" : "text-slate-400 hover:translate-x-1 hover:bg-white/[0.05] hover:text-white"}`}
                    style={active ? (L
                      ? { background: `${n.color}17`, boxShadow: `inset 4px 0 0 ${n.color}` }
                      : { background: `linear-gradient(90deg, ${n.color}33, ${n.color}0d)`, boxShadow: `inset 3px 0 0 ${n.color}, 0 4px 18px ${n.color}22` }) : undefined}>
                    <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-transform duration-200 ${active ? "scale-105" : "group-hover:-translate-y-0.5 group-hover:rotate-[-6deg] group-hover:scale-110"}`}
                      style={active
                        ? (L ? { background: n.color, color: "#fff", boxShadow: `0 4px 0 ${n.color}99` } : { background: `linear-gradient(135deg, ${n.color}, ${n.color}aa)`, color: "#fff", boxShadow: `0 4px 12px ${n.color}66` })
                        : { background: `${n.color}${L ? "1a" : "1f"}`, color: n.color }}>
                      {"emoji" in n && n.emoji ? <span className="text-[18px] leading-none">{n.emoji}</span> : <Icon size={18} strokeWidth={2.4} />}
                    </span>
                    <span className="flex-1 truncate">{n.label}</span>
                    {active && !L && <span className="h-1.5 w-1.5 rounded-full" style={{ background: n.color, boxShadow: `0 0 8px ${n.color}` }} />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Ask Codo — friendly mascot card (opens the AI Assistant) */}
      {/* Ask Codo — compact assistant entry (like Notion AI / Copilot in a sidebar):
          small avatar, one title, one hint, arrow. Thin gradient edge, gentle hover. */}
      <Link href="/my/ai" title="Ask Codo, your AI coding buddy"
        className={`group mx-3 mb-3 mt-2 block rounded-xl bg-gradient-to-r from-fuchsia-500/70 via-violet-500/70 to-cyan-400/70 p-px transition hover:from-fuchsia-500 hover:via-violet-500 hover:to-cyan-400 ${pathname === "/my/ai" ? "shadow-[0_0_14px_rgba(168,85,247,0.45)]" : ""}`}>
        <span className={`flex items-center gap-2.5 rounded-[11px] px-2.5 py-2 ${L ? "bg-white group-hover:bg-[#FAF5FF]" : "bg-[#17122b] group-hover:bg-[#1d1636]"}`}>
          <span className="relative shrink-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/codo.jpg" alt="" className="h-8 w-8 rounded-lg object-cover transition group-hover:scale-105" />
            <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ${L ? "ring-white" : "ring-[#17122b]"}`} />
          </span>
          <span className="min-w-0 flex-1 leading-tight">
            <span className={`block truncate text-[13px] font-extrabold ${L ? "text-[#1E1B4B]" : "text-white"}`}>Ask Codo <span className="text-[11px]">✨</span></span>
            <span className={`block truncate text-[11px] font-medium ${L ? "text-[#6B7280]" : "text-slate-400"}`}>Stuck? Get AI help</span>
          </span>
          <span className={`shrink-0 text-sm transition group-hover:translate-x-0.5 ${L ? "text-[#7C3AED]" : "text-violet-300"}`}>→</span>
        </span>
      </Link>
    </aside>
  );

  const ib = L ? iconBtnLight : iconBtn;

  return (
    <MyContext.Provider value={{ user, coins, refreshCoins }}>
      <div className={L ? `${kidsFont.className} ck-room flex min-h-screen bg-[#F4F1FE] text-[#1E1B4B]` : `${kidsFont.className} ck-room flex min-h-screen bg-[#0f0f1a] text-white`}>
        <div className="sticky top-0 hidden h-screen md:block">{sidebar}</div>

        {open && (
          <div className="fixed inset-0 z-50 flex md:hidden">
            <div className="h-full">{sidebar}</div>
            <button className="flex-1 bg-black/60" onClick={() => setOpen(false)} aria-label="Close menu" />
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className={`ck-keep sticky top-0 z-30 flex items-center gap-3 px-4 py-2.5 backdrop-blur md:px-6 ${L ? "bg-[#F4F1FE]/90" : "bg-[#0f0f1a]/95"}`}>
            <button className={`rounded-lg p-2 md:hidden ${L ? "text-[#5B21B6]" : "text-white/80"}`} onClick={() => setOpen((o) => !o)} aria-label="Menu">
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
            {/* Pages can portal a title here (e.g. the lesson page) so no extra row is needed. */}
            <div id="my-topbar-slot" className="ck-page flex min-w-0 items-center gap-3 empty:hidden" />
            <div className="flex-1" />

            <div className="flex items-center gap-1.5 sm:gap-2">
              {/* Back to the public website (like Udemy / Coursera's "Home" link in the classroom bar) */}
              <Link href="/" title="Go to the CodingKida website"
                className={`flex h-9 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-extrabold transition hover:-translate-y-px ${L ? "border-2 border-[#DBEAFE] bg-white text-[#2563EB] hover:bg-[#EFF6FF]" : "border border-sky-400/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20"}`}>
                <Globe size={15} />
                <span className="hidden md:inline">Website</span>
              </Link>
              {/* Level / XP (Duolingo style) */}
              {xp && (
                // Info only (shows the student's level) — not a link, like the mobile app.
                <div title={`Level ${xp.level} · ${xp.title} · ${xp.xp} XP`}
                  className={`hidden cursor-default select-none items-center gap-2 rounded-full py-1 pl-1 pr-3 lg:flex ${L ? "border-2 border-[#DDD6FE] bg-white" : "border border-violet-400/30 bg-violet-500/10"}`}>
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-500 text-[11px] font-black text-[#431407]">{xp.level}</span>
                  <span className="flex flex-col leading-none">
                    <span className={`text-[11px] font-extrabold ${L ? "font-black text-[#5B21B6]" : "text-violet-100"}`}>{xp.title}</span>
                    <span className={`mt-1 h-1.5 w-16 overflow-hidden rounded-full ${L ? "bg-[#EDE9FE]" : "bg-white/10"}`}><span className="block h-full rounded-full bg-gradient-to-r from-amber-400 to-pink-500" style={{ width: `${Math.max(4, Math.min(100, xp.progressPct || 0))}%` }} /></span>
                  </span>
                </div>
              )}
              <button onClick={() => setPanel("coins")} title="Your coins"
                className={L
                  ? "flex items-center gap-1.5 rounded-full border-b-4 border-[#E0A800] bg-[#FFD84D] px-3.5 py-1.5 transition hover:-translate-y-px active:translate-y-px active:border-b-2"
                  : "flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-gradient-to-r from-amber-400/15 to-orange-500/10 px-3 py-1.5 transition hover:-translate-y-px hover:from-amber-400/25"}>
                <span className="text-base leading-none">🪙</span>
                <span className={`text-sm font-extrabold ${L ? "font-black text-[#7C2D12]" : "text-amber-300"}`}>{coins}</span>
              </button>

              {/* Light / Dark — one round button that flips (🌙 in light, ☀️ in dark), like the app's editor toggle. */}
              <button onClick={() => setThemeMode(L ? "dark" : "light")}
                title={L ? "Switch to Dark mode" : "Switch to Light mode"} aria-label={L ? "Switch to Dark mode" : "Switch to Light mode"}
                className={ib + (L ? " hover:bg-[#EDE9FE]" : " hover:bg-violet-500/20")}>
                <span key={mode} className="ck-flip flex">
                  {L ? <Moon size={16} className="text-[#6D28D9]" /> : <Sun size={16} className="text-amber-300" />}
                </span>
              </button>

              {/* Rewards: Refer & Earn + CK Mall — next to coins, where kids spend/earn them */}
              {!guest && <Drop id="rewards" open={drop} setOpen={setDrop} title="Rewards" light={L}
                trigger={<Gift size={16} className={L ? "text-[#DB2777]" : "text-pink-300"} />} triggerCls={L ? "hover:bg-[#FCE7F3]" : "hover:bg-pink-500/15"}
                head={<><b className="text-sm">🎁 Rewards</b><span className={`text-[11px] ${L ? "text-[#6B7280]" : "text-slate-400"}`}>Earn and spend your coins</span></>}>
                <MenuItem light={L} href="/my/mall" icon={<Store size={16} />} tint="#f59e0b" label="CK Mall" sub="Spend coins on cool stuff" />
                <MenuItem light={L} href="/my/referral" icon={<Gift size={16} />} tint="#ec4899" label="Refer & Earn" sub="Invite friends, win coins" />
                <MenuItem light={L} href="/my/sparks" icon={<Zap size={16} />} tint="#f97316" label="Codo Sparks" sub="Questions for Codo, your AI buddy" />
              </Drop>}
              {guest && (
                <Link href="/signup" className="hidden h-9 items-center rounded-full bg-gradient-to-r from-amber-400 to-pink-500 px-3.5 text-[13px] font-extrabold text-[#1a1a2e] transition hover:-translate-y-px sm:flex">
                  ✨ Sign up free
                </Link>
              )}

              <button onClick={() => setPanel("board")} title="Leaderboard" className={ib + (L ? " hover:bg-[#FEF3C7]" : " hover:bg-amber-400/15")}>
                <Trophy size={16} className={L ? "text-[#D97706]" : "text-amber-400"} />
              </button>
              <button onClick={refreshAll} title="Refresh" className={ib + (L ? " hidden hover:bg-[#DCFCE7] sm:flex" : " hidden hover:bg-emerald-400/15 sm:flex")}>
                <RefreshCw size={15} className={L ? "text-[#16A34A]" : "text-emerald-300"} />
              </button>

              {/* Help — one click straight to Help & Support (no menu needed) */}
              <Link href="/my/help" title="Need help? Ask us!"
                className={`flex h-9 items-center justify-center gap-1.5 rounded-full px-2.5 transition hover:-translate-y-px md:px-3 ${L
                  ? "border-2 border-[#BAE6FD] bg-[#E0F2FE] hover:bg-[#BAE6FD]"
                  : "border border-sky-400/40 bg-gradient-to-r from-sky-500/20 to-cyan-500/10 hover:from-sky-500/30"} ${pathname.startsWith("/my/help") ? "ring-2 ring-sky-400/40" : ""}`}>
                <span className="text-base leading-none">🙋</span><span className={`hidden text-[13px] font-extrabold md:inline ${L ? "font-black text-[#0369A1]" : "text-sky-200"}`}>Help</span>
              </Link>

              <NotificationBell light={L} />

              {/* Profile: account things only */}
              <div className="relative">
                <button onClick={() => { setMenu((m) => !m); setDrop(null); }} title="Your account"
                  className={`flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-pink-500 text-sm font-extrabold text-white ring-2 ring-offset-2 transition hover:scale-105 ${L ? "ring-[#F9A8D4] ring-offset-[#F4F1FE]" : "ring-violet-400/40 ring-offset-[#0f0f1a]"}`}>
                  {initial}
                </button>
                {menu && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setMenu(false)} />
                    <div className={`absolute right-0 top-12 z-40 w-72 overflow-hidden rounded-2xl shadow-2xl ${L ? "border-2 border-[#EDE9FE] bg-white text-[#1E1B4B]" : "border border-white/10 bg-[#1a1a2e]"}`}>
                      {/* Profile card */}
                      <div className={`relative overflow-hidden p-4 ${L ? "bg-gradient-to-br from-[#EDE9FE] via-[#FFF7E6] to-[#E0F2FE]" : "bg-gradient-to-br from-violet-600/40 via-fuchsia-600/20 to-transparent"}`}>
                        <div className="flex items-center gap-3">
                          <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-fuchsia-500 to-pink-500 text-lg font-extrabold text-white ring-2 ${L ? "ring-white" : "ring-white/20"}`}>{initial}</div>
                          <div className="min-w-0">
                            <div className={`truncate font-extrabold ${L ? "font-black" : ""}`}>{user?.name}</div>
                            <div className={`truncate text-xs ${L ? "text-[#6B7280]" : "text-slate-300"}`}>{guest ? "Temporary guest account" : user?.email}</div>
                          </div>
                        </div>
                        {xp && (
                          <div className={`mt-3 rounded-xl px-3 py-2 ${L ? "bg-white/80" : "bg-black/25"}`}>
                            <div className="flex justify-between text-[11px]"><b className={L ? "text-[#B45309]" : "text-amber-300"}>⭐ Level {xp.level} · {xp.title}</b><span className={L ? "font-bold text-[#6B7280]" : "text-slate-400"}>{xp.xp} XP</span></div>
                            <div className={`mt-1.5 h-1.5 overflow-hidden rounded-full ${L ? "bg-[#EDE9FE]" : "bg-white/10"}`}><div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-pink-500" style={{ width: `${Math.max(4, Math.min(100, xp.progressPct || 0))}%` }} /></div>
                          </div>
                        )}
                      </div>
                      <div className="p-1.5">
                        {!guest && <MenuItem light={L} href="/my/profile" icon={<User size={16} />} tint="#8b5cf6" label="My Profile" />}
                        {!guest && <MenuItem light={L} href="/my/orders" icon={<Receipt size={16} />} tint="#14b8a6" label="My Orders" />}
                        <MenuItem light={L} href="/my/rate" icon={<Star size={16} />} tint="#22c55e" label="Rate Us" />
                        <MenuItem light={L} href="/my/about" icon={<Info size={16} />} tint="#06b6d4" label="About Us" />
                      </div>
                      <div className={`p-1.5 ${L ? "border-t-2 border-[#F5F3FF]" : "border-t border-white/10"}`}>
                        <button onClick={logout} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold ${L ? "font-bold text-[#DC2626] hover:bg-[#FEE2E2]" : "text-red-400 hover:bg-red-500/10"}`}>
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-500/10"><LogOut size={16} /></span> {guest ? "Leave guest mode" : "Logout"}
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>
          {guest && (
            <div className={`ck-keep mx-4 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-2xl px-4 py-2.5 text-sm md:mx-6 ${L ? "border-2 border-[#FDE68A] bg-[#FFF7E6]" : "border border-amber-400/30 bg-gradient-to-r from-amber-500/15 via-pink-500/10 to-violet-500/10"}`}>
              <span className="text-lg">👋</span>
              <span className={`min-w-0 flex-1 font-semibold ${L ? "font-bold text-[#92400E]" : "text-amber-100"}`}>
                You&apos;re trying CodingKida as a <b>guest</b>. Quizzes, coins and badges all work, but they&apos;re deleted when you leave.
              </span>
              <Link href="/signup" className="rounded-full bg-gradient-to-r from-amber-400 to-pink-500 px-3.5 py-1.5 text-xs font-extrabold text-[#1a1a2e]">Sign up free to keep learning</Link>
            </div>
          )}
          <main className={`min-w-0 flex-1 px-4 md:px-6 ${pathname.startsWith("/my/code") || /^\/my\/live\/.+/.test(pathname) || pathname === "/my/ai" ? "" : "pb-10"}`}>{children}</main>
        </div>
        {panel === "coins" && <CoinsModal onClose={() => setPanel(null)} />}
        {panel === "board" && <LeaderboardModal onClose={() => setPanel(null)} />}
        {leaveTo && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 px-4" onClick={() => !leaving && setLeaveTo(null)}>
            <div className={`ck-keep w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl ${L ? "border-2 border-[#EDE9FE] bg-white text-[#1E1B4B]" : "border border-white/10 bg-[#1a1a2e]"}`} onClick={(e) => e.stopPropagation()}>
              <div className="text-5xl">🚪</div>
              <h2 className="mt-3 text-xl font-extrabold">Are you leaving?</h2>
              <p className={`mt-2 text-sm ${L ? "text-[#4B5563]" : "text-slate-300"}`}>
                You&apos;re in guest mode. If you leave My Classroom, your coins, badges, quiz answers and progress will be <b className={L ? "text-[#DB2777]" : "text-pink-300"}>deleted</b>.
              </p>
              <p className="mt-2 text-xs text-slate-400">Sign up for free to keep everything next time.</p>
              <div className="mt-5 flex flex-col gap-2">
                <button onClick={() => setLeaveTo(null)} disabled={leaving}
                  className="rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-5 py-2.5 text-sm font-extrabold text-white disabled:opacity-60">
                  Stay and keep learning
                </button>
                <button onClick={() => endGuest(leaveTo)} disabled={leaving}
                  className={`rounded-xl border border-red-400/30 px-5 py-2.5 text-sm font-bold hover:bg-red-500/10 disabled:opacity-60 ${L ? "text-[#DC2626]" : "text-red-300"}`}>
                  {leaving ? "Deleting guest data…" : "Yes, leave and delete"}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </MyContext.Provider>
  );
}

const iconBtn = "flex h-9 w-9 items-center justify-center rounded-full border border-white/10 bg-white/5 transition hover:-translate-y-px";
const iconBtnLight = "flex h-9 w-9 items-center justify-center rounded-full border-2 border-[#EDE9FE] bg-white transition hover:-translate-y-px";

/** Small top-bar dropdown (Rewards / Help). Only one open at a time via `open` id. */
function Drop({ id, open, setOpen, title, trigger, triggerCls, head, children, wide, light }: {
  id: string; open: string | null; setOpen: (v: string | null) => void; title: string; wide?: boolean; light?: boolean;
  trigger: React.ReactNode; triggerCls: string; head: React.ReactNode; children: React.ReactNode;
}) {
  const isOpen = open === id;
  return (
    <div className="relative">
      <button onClick={() => setOpen(isOpen ? null : id)} title={title}
        className={`${wide ? "flex h-9 items-center justify-center rounded-full border transition hover:-translate-y-px" : light ? iconBtnLight : iconBtn} ${triggerCls} ${isOpen ? (light ? "ring-2 ring-[#DDD6FE]" : "ring-2 ring-white/15") : ""}`}>{trigger}</button>
      {isOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(null)} />
          <div className={`absolute right-0 top-12 z-40 w-64 overflow-hidden rounded-2xl shadow-2xl ${light ? "border-2 border-[#EDE9FE] bg-white text-[#1E1B4B]" : "border border-white/10 bg-[#1a1a2e]"}`}>
            <div className={`flex flex-col gap-0.5 px-4 py-3 ${light ? "border-b-2 border-[#F5F3FF] bg-[#F4F1FE]" : "border-b border-white/10 bg-white/[0.03]"}`}>{head}</div>
            <div className="p-1.5" onClick={() => setOpen(null)}>{children}</div>
          </div>
        </>
      )}
    </div>
  );
}

/** Menu row with a coloured icon tile (kid-friendly, easy to scan). */
function MenuItem({ href, icon, tint, label, sub, light }: { href: string; icon: React.ReactNode; tint: string; label: string; sub?: string; light?: boolean }) {
  return (
    <Link href={href} className={`group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${light ? "hover:bg-[#F5F3FF]" : "hover:bg-white/[0.06]"}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition group-hover:scale-110" style={{ background: `${tint}${light ? "1f" : "22"}`, color: tint }}>{icon}</span>
      <span className="min-w-0">
        <span className={`block ${light ? "font-extrabold text-[#1E1B4B]" : "font-semibold text-white"}`}>{label}</span>
        {sub && <span className={`block truncate text-[11px] ${light ? "font-semibold text-[#6B7280]" : "text-slate-400"}`}>{sub}</span>}
      </span>
    </Link>
  );
}
