"use client";
import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Menu, X, ChevronDown, User, ShieldCheck, LogOut, Search, BookOpen, Settings } from "lucide-react";
import { getToken, isGuestSession, logoutUser } from "@/services/auth";
import SearchBar from "@/components/SearchBar";
import { useAuthModal } from "@/context/AuthModalContext";
import DesktopAuthModal from "@/components/DesktopAuthModal";
import AdminAuthModal from "@/components/AdminAuthModal";

// Header links from the website blueprint. Tutorials, playground and the weekly
// challenge live inside Free Learning (and the footer).
const links = [
  { label: "Courses",       href: "/courses" },
  { label: "Free Learning", href: "/free-learning" },
  { label: "Live Classes",  href: "/live-classes" },
  { label: "For Schools",   href: "/for-schools" },
  { label: "Pricing",       href: "/pricing" },
];

/**
 * variant "light": white glass bar for the bright public website (home + KidsPage pages).
 * variant "dark" (default): unchanged look for the admin pages, /dashboard and /profile.
 */
export default function Navbar({ variant = "dark" }: { variant?: "dark" | "light" } = {}) {
  const L = variant === "light";
  const [searchOpen, setSearchOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [loginDropdown, setLoginDropdown] = useState(false);
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [userInitial, setUserInitial] = useState("U");
  const [profileDropdown, setProfileDropdown] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [userRole, setUserRole] = useState<string>("user");
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  const { openAuthModal } = useAuthModal();
  const [desktopAuthOpen, setDesktopAuthOpen] = useState(false);
  const [authSignup, setAuthSignup] = useState(false);
  const [adminAuthOpen, setAdminAuthOpen] = useState(false);

  useEffect(() => {
    // A guest (try-a-free-lesson) session is not a real login: show Login / Sign up.
    const token = isGuestSession() ? null : getToken();
    setLoggedIn(!!token);
    if (token) {
      const email = localStorage.getItem("userEmail") || "";
      setUserInitial(email ? email.charAt(0).toUpperCase() : "U");
      // Get role from stored user data
      try {
        const userData = JSON.parse(localStorage.getItem("user") || "{}");
        if (userData.role) setUserRole(userData.role);
      } catch {}
      // Fetch avatar from server
      fetch("/api/student/avatar", { headers: { Authorization: `Bearer ${token}` } })
        .then(res => res.json())
        .then(data => { if (data.success && data.avatarUrl) setAvatarUrl(data.avatarUrl); })
        .catch(() => {});
    }
  }, []);

  // Listen for avatar updates from profile page
  useEffect(() => {
    const handleAvatarUpdate = () => {
      const token = getToken();
      if (token) {
        fetch("/api/student/avatar", { headers: { Authorization: `Bearer ${token}` } })
          .then(res => res.json())
          // A removed photo comes back as null → show the initial again.
          .then(data => { if (data.success) setAvatarUrl(data.avatarUrl || null); })
          .catch(() => {});
      }
    };
    window.addEventListener("avatar-updated", handleAvatarUpdate);
    return () => window.removeEventListener("avatar-updated", handleAvatarUpdate);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const current = window.scrollY;
      setScrolled(current > 50);
      setHidden(current > lastScrollY.current && current > 80);
      lastScrollY.current = current;
    };
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setLoginDropdown(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) {
        setProfileDropdown(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const router = useRouter();
  const pathname = usePathname();

  // Both "admin" and "super-admin" are treated as admins in the UI (both can
  // access Course Management). The old check only matched "admin", so
  // super-admins wrongly saw the student menu.
  const isAdmin = userRole === "admin" || userRole === "super-admin";


  return (
    <nav className={`fixed top-0 w-full z-50 transition-all duration-300 backdrop-blur-xl ${
      L
        ? `border-b ${scrolled ? "bg-white/90 border-[#ECE8F8] shadow-[0_8px_30px_-18px_rgba(76,29,149,0.35)]" : "bg-white/70 border-transparent"}`
        : `border-b border-white/8 ${scrolled ? "bg-[#0f0f1a]/98" : "bg-[#0f0f1a]/85"}`
    } ${hidden ? "-translate-y-full" : "translate-y-0"}`}>
      <div className="px-4 md:px-10 flex items-center h-16 gap-4 relative">
        {/* MOBILE: Hamburger + Logo (left) */}
        <div className="flex md:hidden items-center gap-2">
          <button className={`${L ? "text-[#1E1B4B]" : "text-white"} p-1`} onClick={() => setOpen(!open)} aria-label="Menu">
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
          <Link href="/" className={`flex items-center gap-1.5 font-extrabold text-sm ${L ? "text-[#1E1B4B]" : "text-white"}`}>
            <Image src="/logo.jpg" alt="CodingKida" width={26} height={26} className="rounded-md object-contain" />
            <span>Coding<span style={{color:"#ef4444"}}>K</span><span style={{color:"#f59e0b"}}>i</span><span style={{color:"#22c55e"}}>d</span>a</span>
          </Link>
        </div>

        {/* MOBILE: Login/Profile (right) */}
        <div className="flex md:hidden ml-auto">
          {loggedIn === null ? (
            <div className="w-9 h-9" />
          ) : loggedIn ? (
            <Link href="/profile"
              className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white overflow-hidden"
              style={{ background: avatarUrl ? "none" : "linear-gradient(135deg,#7c3aed,#ec4899)" }}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="w-full h-full object-cover rounded-full" />
              ) : (
                userInitial
              )}
            </Link>
          ) : (
            <button onClick={() => openAuthModal()}
              className={`text-xs font-semibold text-white bg-purple-600 px-3.5 py-2 whitespace-nowrap ${L ? "rounded-xl shadow-[0_6px_16px_-6px_rgba(124,58,237,0.6)]" : "rounded-lg"}`}>
              Login/Register
            </button>
          )}
        </div>

        {/* DESKTOP: Logo (left) — UNCHANGED */}
        <Link href="/" className={`hidden md:flex items-center gap-2 font-extrabold text-xl flex-shrink-0 ${L ? "text-[#1E1B4B]" : "text-white"}`}>
          <Image src="/logo.jpg" alt="CodingKida" width={36} height={36} className={`rounded-md object-contain ${L ? "shadow-sm ring-1 ring-[#ECE8F8]" : ""}`} />
          <span>Coding<span style={{color:"#ef4444"}}>K</span><span style={{color:"#f59e0b"}}>i</span><span style={{color:"#22c55e"}}>d</span>a</span>
        </Link>

        {/* Search Bar - near logo */}
        <div className="hidden xl:flex ml-2">
          <SearchBar placeholder="Search for courses..." className="max-w-xs w-64" tone={L ? "light" : "dark"} />
        </div>

        {/* Nav links - centered */}
        <div className={`hidden md:flex items-center ml-4 lg:ml-8 ${L ? "gap-1 lg:gap-1.5" : "gap-4 lg:gap-6"}`}>
          {links.map((l) => {
            const active = pathname === l.href || (l.href !== "/" && pathname?.startsWith(`${l.href}/`));
            return (
              <Link key={l.label} href={l.href}
                className={L
                  ? `rounded-full px-3.5 py-2 text-sm font-bold transition-colors whitespace-nowrap ${active ? "bg-[#F1ECFE] text-[#6D28D9]" : "text-[#4B4F6B] hover:bg-[#F6F3FF] hover:text-[#1E1B4B]"}`
                  : `text-sm font-medium transition-colors whitespace-nowrap ${pathname === l.href ? "text-white" : "text-slate-400 hover:text-white"}`}
              >
                {l.label}
              </Link>
            );
          })}
          <Link href="/download"
            className={L
              ? "hidden lg:flex rounded-full px-3.5 py-2 text-[#4B4F6B] hover:bg-[#F6F3FF] hover:text-[#1E1B4B] text-sm font-bold transition-colors whitespace-nowrap items-center gap-1.5"
              : "hidden lg:flex text-slate-400 hover:text-white text-sm font-medium transition-colors whitespace-nowrap items-center gap-1.5"}>
            <span>⬇</span> App
          </Link>
        </div>

        {/* Profile/Login - always at extreme right end */}
        <div className="hidden md:flex ml-auto flex-shrink-0">
          <div className="transition-opacity duration-300">
            {loggedIn === null ? (
              <div className="w-9 h-9" />
            ) : loggedIn ? (
              <div className="relative" ref={profileRef}>
                <button
                  onClick={() => setProfileDropdown(!profileDropdown)}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white hover:scale-105 transition-all overflow-hidden"
                  style={{ background: avatarUrl ? "none" : "linear-gradient(135deg,#7c3aed,#ec4899)" }}
                >
                  {avatarUrl ? (
                    <img src={avatarUrl} alt="" className="w-full h-full object-cover rounded-full" />
                  ) : (
                    userInitial
                  )}
                </button>
                {profileDropdown && (
                  <div className={`absolute right-0 mt-2 w-56 bg-[#16213e] border border-white/10 rounded-xl shadow-xl overflow-hidden z-50 ${L ? "ck-navmenu-light" : ""}`}>
                    {/* User Info Header */}
                    <div className="px-4 py-3 border-b border-white/8">
                      <p className="text-sm font-semibold text-white truncate">{userInitial === "U" ? "User" : `${userInitial}...`}</p>
                      <p className="text-xs text-slate-400 truncate">{localStorage.getItem("userEmail") || ""}</p>
                      {isAdmin && (
                        <span className="text-[9px] font-bold uppercase tracking-wider text-red-400 bg-red-500/10 px-2 py-0.5 rounded-full mt-1 inline-block">{userRole === "super-admin" ? "Super Admin" : "Admin"}</span>
                      )}
                    </div>
                    {/* Navigation Items — Role-based */}
                    {isAdmin ? (
                      <>
                        <Link href="/admin/dashboard" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <ShieldCheck size={15} className="text-red-400" /> Course Management
                        </Link>
                        <Link href="/dashboard" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <User size={15} className="text-purple-400" /> My Dashboard
                        </Link>
                        <Link href="/my/dashboard" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <BookOpen size={15} className="text-purple-400" /> My Classroom
                        </Link>
                        <div className="h-px bg-white/8" />
                        <Link href="/profile" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <Settings size={15} className="text-slate-400" /> Edit Profile
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link href="/my/dashboard" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm font-semibold text-white hover:bg-white/5 transition-colors">
                          <User size={15} className="text-purple-400" /> My Classroom
                        </Link>
                        <Link href="/my/courses" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <BookOpen size={15} className="text-purple-400" /> My Courses
                        </Link>
                        <Link href="/dashboard" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <Settings size={15} className="text-slate-400" /> Plans &amp; Offers
                        </Link>
                        <div className="h-px bg-white/8" />
                        <Link href="/profile" onClick={() => setProfileDropdown(false)}
                          className="flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors">
                          <Settings size={15} className="text-slate-400" /> Edit Profile
                        </Link>
                      </>
                    )}
                    <div className="h-px bg-white/8" />
                    <button
                      onClick={() => { logoutUser(); setLoggedIn(false); setProfileDropdown(false); localStorage.removeItem("user"); localStorage.removeItem("userEmail"); localStorage.removeItem("ck_token"); router.push("/"); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-red-500/10 hover:text-red-400 transition-colors"
                    >
                      <LogOut size={15} className="text-red-400" /> Logout
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="relative flex items-center gap-2" ref={dropdownRef}>
                <button
                  onClick={() => { setLoginDropdown(false); setAuthSignup(true); setDesktopAuthOpen(true); }}
                  className="hidden lg:inline-flex text-xs font-bold text-[#1E1B4B] bg-[#FFD84D] hover:brightness-105 px-4 py-3 rounded-xl whitespace-nowrap"
                >
                  Get Started
                </button>
                <button
                  onClick={() => setLoginDropdown(!loginDropdown)}
                  className="relative flex items-center gap-1.5 text-xs font-bold text-white px-5 py-3 rounded-xl whitespace-nowrap transition-all duration-300 hover:scale-105 hover:shadow-[0_0_20px_rgba(124,58,237,0.5)] bg-purple-600 hover:bg-purple-700"
                  style={{
                    boxShadow: "0 4px 15px rgba(124,58,237,0.35)",
                  }}
                >
                  Login <ChevronDown size={15} className={`transition-transform ${loginDropdown ? "rotate-180" : ""}`} />
                </button>
                {loginDropdown && (
                  <div className={`absolute right-0 top-full mt-2 w-48 bg-[#16213e] border border-white/10 rounded-xl shadow-xl overflow-hidden z-50 ${L ? "ck-navmenu-light" : ""}`}>
                    <button onClick={() => { setLoginDropdown(false); setAuthSignup(false); setDesktopAuthOpen(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors text-left">
                      <User size={16} className="text-purple-400" /> Student Login
                    </button>
                    <div className="h-px bg-white/8" />
                    <button onClick={() => { setLoginDropdown(false); setAdminAuthOpen(true); }}
                      className="w-full flex items-center gap-3 px-4 py-3 text-sm text-slate-300 hover:bg-white/5 hover:text-white transition-colors text-left">
                      <ShieldCheck size={16} className="text-red-400" /> Admin Login
                    </button>
                  </div>
                )}
              </div>
            )}
            </div>
          </div>
      </div>

      {/* Mobile Menu — Portal (full screen overlay, works on all pages) */}
      {open && mounted && createPortal(
        <div className={`md:hidden fixed inset-x-0 top-16 bottom-0 z-[9999] bg-[#0f0f1a] overflow-y-auto ${L ? "ck-navmenu-light ck-navmenu-sheet" : ""}`}>
          <div className="px-5 py-4 flex flex-col gap-4">
            {/* Search inside menu */}
            <div className="pb-3 border-b border-white/8">
              <SearchBar placeholder="Search for courses..." className="w-full" tone={L ? "light" : "dark"} />
            </div>

            {links.map((l) => (
              <Link key={l.label} href={l.href} onClick={() => setOpen(false)}
                className="text-slate-300 text-sm font-medium text-left">
                {l.label}
              </Link>
            ))}
            <Link href="/download" onClick={() => setOpen(false)}
              className="text-slate-300 text-sm font-medium text-left flex items-center gap-2">
              <span>⬇</span> Download App
            </Link>
            {loggedIn && (
              <>
                <Link href="/my/dashboard" onClick={() => setOpen(false)}
                  className="text-white text-sm font-semibold text-left cursor-pointer flex items-center gap-2">
                  <User size={14} className="text-purple-400" /> My Classroom
                </Link>
                <Link href="/my/courses" onClick={() => setOpen(false)}
                  className="text-slate-300 text-sm font-medium text-left cursor-pointer flex items-center gap-2">
                  <BookOpen size={14} className="text-purple-400" /> My Courses
                </Link>
                <Link href="/profile" onClick={() => setOpen(false)}
                  className="text-slate-300 text-sm font-medium text-left cursor-pointer flex items-center gap-2">
                  <Settings size={14} className="text-slate-400" /> Edit Profile
                </Link>
                {isAdmin && (
                  <Link href="/admin/dashboard" onClick={() => setOpen(false)}
                    className="text-slate-300 text-sm font-medium text-left cursor-pointer flex items-center gap-2">
                    <ShieldCheck size={14} className="text-red-400" /> Course Management
                  </Link>
                )}
              </>
            )}
            <div className="flex flex-col gap-2 pt-2">
              {loggedIn ? (
                <button
                  onClick={() => { logoutUser(); setLoggedIn(false); setOpen(false); localStorage.removeItem("user"); localStorage.removeItem("userEmail"); localStorage.removeItem("ck_token"); router.push("/"); }}
                  className="flex items-center gap-2 text-sm font-semibold border border-white/10 text-red-400 py-2 px-4 rounded-lg">
                  <LogOut size={15} /> Logout
                </button>
              ) : (
                <>
                  <button onClick={() => { setOpen(false); openAuthModal(); }} className="flex items-center gap-2 text-sm font-semibold border border-white/10 text-white py-2 px-4 rounded-lg w-full">
                    <User size={15} className="text-purple-400" /> Student Login
                  </button>
                  <Link href="/admin/login" onClick={() => setOpen(false)} className="flex items-center gap-2 text-sm font-semibold border border-white/10 text-white py-2 px-4 rounded-lg">
                    <ShieldCheck size={15} className="text-red-400" /> Admin Login
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
      {/* Desktop Auth Modal */}
      <DesktopAuthModal isOpen={desktopAuthOpen} startInSignup={authSignup} onClose={() => setDesktopAuthOpen(false)} />
      {/* Admin Auth Modal */}
      <AdminAuthModal isOpen={adminAuthOpen} onClose={() => setAdminAuthOpen(false)} />
    </nav>
  );
}
