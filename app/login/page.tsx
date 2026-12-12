"use client";
import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { X, Loader2, CheckCircle, Mail, Eye, EyeOff, Code, Users, BookOpen, TrendingUp } from "lucide-react";
import Navbar from "@/components/Navbar";
import { loginUser, saveToken, LoginError } from "@/services/auth";
import { getWebDevice, signInWithDeviceChoice, type DeviceLimitData } from "@/app/lib/web-device";
import { useDeviceChoice } from "@/hooks/useDeviceChoice";
import { consentBlocked } from "@/app/lib/consent-client";
import SignupExtraFields from "@/components/SignupExtraFields";
import { checkSignup } from "@/app/lib/signup-check";
import { explainSignupResponse, showProblem, NETWORK_PROBLEM, type SignupField } from "@/app/lib/signup-errors";

/* ── Browser password manager (Credential Management API) ──
   Our login form is sent with JavaScript (no page reload), so some browsers
   never notice it and don't offer "Save password". Chrome / Edge / Opera let
   us hand the login to their own password manager directly; the browser shows
   its normal "Save password?" prompt and stores it securely. We never keep the
   password ourselves. Browsers without this API (Safari, Firefox) still use
   the normal form detection (the fields have the right autocomplete names). */
type PwCred = { id: string; password: string };
type PwCredCtor = new (data: { id: string; password: string; name?: string }) => Credential;

async function savePasswordInBrowser(id: string, password: string): Promise<void> {
  try {
    const Ctor = (window as unknown as { PasswordCredential?: PwCredCtor }).PasswordCredential;
    if (!Ctor || !navigator.credentials?.store) return;
    await navigator.credentials.store(new Ctor({ id, password, name: id }));
  } catch { /* the visitor said no, or the browser blocked it: fine */ }
}

async function loadPasswordFromBrowser(): Promise<PwCred | null> {
  try {
    if (!(window as unknown as { PasswordCredential?: unknown }).PasswordCredential || !navigator.credentials?.get) return null;
    // "silent": fill in only when the browser can do it without a popup.
    const cred = (await navigator.credentials.get({ password: true, mediation: "silent" } as CredentialRequestOptions)) as (Credential & { password?: string }) | null;
    return cred && cred.password ? { id: cred.id, password: cred.password } : null;
  } catch { return null; }
}

/* ── Forgot Password Modal ── */
function ForgotPasswordModal({ onClose }: { onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const isValidEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email.trim()) return setError("Please enter your email address.");
    if (!isValidEmail(email)) return setError("Please enter a valid email address.");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccess(true);
      } else {
        setError(data.message || "Something went wrong.");
      }
    } catch {
      setError("Network error. Please try again.");
    }
    setLoading(false);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center px-4"
      style={{ background: "rgba(0,0,0,0.5)", backdropFilter: "blur(10px)" }}
      onClick={e => e.target === e.currentTarget && onClose()}>
      <motion.div initial={{ opacity: 0, scale: 0.92, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.92, y: 20 }}
        transition={{ type: "spring", stiffness: 300, damping: 28 }}
        className="w-full max-w-sm rounded-2xl p-7 relative bg-white shadow-2xl">
        <button onClick={onClose} className="absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-all"><X size={14} /></button>
        <AnimatePresence mode="wait" initial={false}>
          {!success ? (
            <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
              <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-4 bg-purple-100"><Mail size={18} className="text-purple-600" /></div>
              <h3 className="text-xl font-extrabold text-slate-900 mb-1">Forgot Password?</h3>
              <p className="text-slate-500 text-sm mb-6">Enter your registered email and we&apos;ll send you a reset link.</p>
              {error && <div className="bg-red-50 border border-red-200 text-red-600 text-xs px-4 py-3 rounded-xl mb-4">⚠️ {error}</div>}
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1.5">Email Address</label>
                  <input type="email" placeholder="you@example.com" value={email} onChange={e => { setEmail(e.target.value); setError(""); }}
                    className="w-full bg-slate-50 border border-slate-200 focus:border-purple-500 rounded-xl px-4 py-3 text-slate-900 text-sm outline-none transition-colors placeholder:text-slate-400" />
                </div>
                <motion.button type="submit" disabled={loading} whileHover={!loading ? { scale: 1.02 } : {}} whileTap={!loading ? { scale: 0.97 } : {}}
                  className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white text-sm transition-all duration-200 disabled:opacity-60 bg-purple-600 hover:bg-purple-700">
                  {loading ? <><motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Loader2 size={16} /></motion.div> Sending...</> : "Send Reset Link"}
                </motion.button>
              </form>
              <button onClick={onClose} className="w-full text-center text-xs text-slate-500 hover:text-slate-700 transition-colors mt-4">← Back to Login</button>
            </motion.div>
          ) : (
            <motion.div key="success" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} className="text-center py-4">
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 300, damping: 20, delay: 0.1 }} className="w-14 h-14 rounded-full flex items-center justify-center mx-auto mb-4 bg-green-100"><CheckCircle size={28} className="text-green-600" /></motion.div>
              <h3 className="text-xl font-extrabold text-slate-900 mb-2">Check Your Email</h3>
              <p className="text-slate-500 text-sm mb-1">Password reset link sent to:</p>
              <p className="text-purple-600 text-sm font-semibold mb-6">{email}</p>
              <p className="text-slate-400 text-xs mb-6">Didn&apos;t receive it? Check your spam folder or try again.</p>
              <motion.button whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} onClick={onClose} className="w-full py-3 rounded-xl font-semibold text-white text-sm bg-purple-600 hover:bg-purple-700">Back to Login</motion.button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </motion.div>
  );
}

/* ── Login Page ── */
function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ask: askDevice, dialog: deviceDialog } = useDeviceChoice();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [showForgot, setShowForgot] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [isSignup, setIsSignup] = useState(searchParams.get("mode") === "signup");
  const [remember, setRemember] = useState(true);
  // Pre-fill the remembered email; follow ?mode=signup even when already on this page.
  useEffect(() => {
    try { const saved = localStorage.getItem("ck_remember_email"); if (saved) setEmail((e) => e || saved); } catch { /* ignore */ }
    // Fill in a login the browser saved earlier (Chrome / Edge, no popup).
    loadPasswordFromBrowser().then((cred) => {
      if (!cred) return;
      setEmail((e) => e || cred.id);
      setPassword((p) => p || cred.password);
    });
  }, []);
  const modeParam = searchParams.get("mode");
  useEffect(() => { if (modeParam === "signup") setIsSignup(true); }, [modeParam]);
  const [showSignupPassword, setShowSignupPassword] = useState(false);

  // Signup state
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupMobile, setSignupMobile] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [signupDob, setSignupDob] = useState("");
  const [parentName, setParentName] = useState("");
  const [parentEmail, setParentEmail] = useState("");
  const [parentPhone, setParentPhone] = useState("");
  const [studentClass, setStudentClass] = useState("");
  const [school, setSchool] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [notice, setNotice] = useState("");
  const [signupField, setSignupField] = useState<SignupField>(null);

  // OTP state
  const [otpEmail, setOtpEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpMsg, setOtpMsg] = useState("");
  const [otpMsgType, setOtpMsgType] = useState<"error" | "success">("error");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!email || !password) return setError("Please fill all fields!");
    if (!email.includes("@")) return setError("Please enter a valid email!");
    if (password.length < 8) return setError("Password must be at least 8 characters!");
    setLoading(true);
    try {
      // Device limit: the student picks which device to sign out, then the same password signs in here.
      const data = await signInWithDeviceChoice(async (replaceDeviceId) => {
        try {
          return { done: await loginUser({ email, password }, replaceDeviceId) };
        } catch (err) {
          if (err instanceof LoginError && err.code === "DEVICE_LIMIT") return { limit: err.data as DeviceLimitData };
          throw err;
        }
      }, askDevice);
      if (!data) { setError("Sign-in cancelled. This account is already signed in on the maximum number of devices."); return; }
      saveToken(data.token);
      localStorage.setItem("userEmail", email);
      localStorage.setItem("user", JSON.stringify({ email, role: "user" }));
      // Remember me: keep the email, and ask the browser's own password manager
      // to save the login (we never store the password ourselves).
      try { if (remember) localStorage.setItem("ck_remember_email", email.trim()); else localStorage.removeItem("ck_remember_email"); } catch { /* ignore */ }
      if (remember) await savePasswordInBrowser(email.trim(), password);

      const isNewUser = localStorage.getItem("isNewUser");
      const surveyDone = localStorage.getItem("surveyCompleted");
      const flow = searchParams.get("flow");
      const redirect = searchParams.get("redirect");
      localStorage.setItem("ck_token", data.token);
      // Students under 18 whose parent isn't verified yet (deadline passed): finish that first.
      if (await consentBlocked(data.token)) { router.replace("/parent-consent"); return; }
      if (redirect) { router.replace(decodeURIComponent(redirect)); }
      else if (flow === "free") { localStorage.removeItem("isNewUser"); router.replace("/my/dashboard"); }
      else if (flow === "survey") { localStorage.removeItem("isNewUser"); router.replace("/recommendation"); }
      else if (isNewUser && !surveyDone) { localStorage.removeItem("isNewUser"); router.replace("/"); setTimeout(() => { document.getElementById("survey")?.scrollIntoView({ behavior: "smooth" }); }, 400); }
      else { router.replace("/my/dashboard"); }
    } catch (err) { setError(err instanceof Error ? err.message : "Something went wrong!"); }
    finally { setLoading(false); }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError("");
    setSignupField(null);
    const checked = checkSignup({
      name: signupName, email: signupEmail, mobile: signupMobile, password: signupPassword,
      dob: signupDob, studentClass, school, agreed, parentName, parentEmail, parentPhone,
    });
    if ("error" in checked) return reportSignup(checked.error, checked.field);
    setSignupLoading(true);
    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...checked.body, device: getWebDevice() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const p = explainSignupResponse(res.status, data);
        return reportSignup(p.message, p.field);
      }
      const flow = searchParams.get("flow") || "";
      if (flow === "free") { router.replace("/login?flow=free"); }
      else if (flow === "survey") { router.replace("/login?flow=survey"); }
      else {
        localStorage.setItem("isNewUser", "true");
        setEmail(signupEmail.trim());
        setError("");
        setNotice("✅ Account created. Log in with your email and password to continue.");
        setIsSignup(false);
      }
    } catch { reportSignup(NETWORK_PROBLEM.message, null); }
    finally { setSignupLoading(false); }
  };

  // Show a sign-up problem: message next to the button, the field marked red, scroll to it.
  const reportSignup = (message: string, field: SignupField) => {
    setSignupError(message);
    setSignupField(field);
    showProblem(field, "signup-error-box");
  };
  const fieldClass = (f: SignupField) =>
    `w-full bg-slate-50 border ${signupField === f ? "border-red-500 ring-2 ring-red-200" : "border-slate-200"} focus:border-purple-500 rounded-xl px-4 py-3 text-slate-900 text-sm outline-none transition-colors placeholder:text-slate-400`;

  return (
    <>
      <Navbar />
      <main className="h-screen bg-white pt-16 overflow-hidden">
        <div className="flex h-[calc(100vh-64px)]">

          {/* LEFT SIDE — Branding */}
          <div className="hidden lg:flex lg:w-1/2 relative overflow-hidden flex-col p-10 bg-gradient-to-br from-slate-50 to-purple-50">
            {/* Decorative dots */}
            <div className="absolute top-20 left-20 flex gap-2 opacity-40">
              <div className="w-2 h-2 rounded-full bg-purple-400"></div>
              <div className="w-2 h-2 rounded-full bg-purple-300"></div>
              <div className="w-2 h-2 rounded-full bg-purple-200"></div>
            </div>
            <div className="absolute top-16 right-32">
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M10 0L12 8L20 10L12 12L10 20L8 12L0 10L8 8L10 0Z" fill="rgba(124,58,237,0.3)"/></svg>
            </div>

            {/* Content */}
            <div className="relative z-10">
              <h1 className="text-3xl font-extrabold text-slate-900 leading-tight mb-2">
                Learn. Code.<br />
                <span className="text-purple-600">Build the Future.</span>
              </h1>
              <p className="text-slate-600 text-xs mt-2 max-w-sm leading-relaxed">
                Join thousands of learners and master in-demand skills with expert-led courses and real-world projects.
              </p>

              {/* Features */}
              <div className="mt-6 space-y-3">
                {[
                  { icon: <Users size={16} />, color: "bg-purple-100 text-purple-600", title: "Expert Instructors", desc: "Learn from industry professionals and top developers." },
                  { icon: <Code size={16} />, color: "bg-blue-100 text-blue-600", title: "Hands-on Projects", desc: "Build real projects and strengthen your portfolio." },
                  { icon: <TrendingUp size={16} />, color: "bg-orange-100 text-orange-600", title: "Track Progress", desc: "Track your learning and achieve your goals effectively." },
                ].map(item => (
                  <div key={item.title} className="flex items-start gap-3">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${item.color}`}>{item.icon}</div>
                    <div>
                      <p className="text-slate-900 font-bold text-xs">{item.title}</p>
                      <p className="text-slate-500 text-[11px]">{item.desc}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3D Student Illustration + Stats Card overlapping */}
            <div className="flex-1 flex flex-col items-start justify-end relative mt-2">
              <img src="/student.png" alt="Student learning" className="max-h-[320px] object-contain drop-shadow-xl relative z-10 -ml-4" />
              {/* Stats Card - overlapping image bottom */}
              <div className="relative z-20 -mt-6 bg-white rounded-2xl shadow-lg border border-slate-100 px-6 py-4 flex items-center justify-between w-full max-w-sm">
              {[
                { icon: <BookOpen size={16} className="text-purple-500" />, value: "3+", label: "Courses" },
                { icon: <TrendingUp size={16} className="text-yellow-500" />, value: "3 months", label: "Access per plan" },
              ].map((s, i) => (
                <div key={s.label} className="text-center">
                  <div className="flex items-center justify-center gap-1 mb-1">{s.icon}<span className="text-lg font-extrabold text-slate-900">{s.value}</span></div>
                  <p className="text-slate-400 text-[10px]">{s.label}</p>
                </div>
              ))}
              </div>
            </div>
          </div>

          {/* RIGHT SIDE — Login/Signup Form */}
          {/* Scrolls on its own (thin visible scrollbar); my-auto keeps short forms centred
              without cutting off the top of tall ones. */}
          <div className="w-full lg:w-1/2 flex justify-center px-6 py-8 bg-white overflow-y-auto overscroll-contain [scrollbar-width:thin] [scrollbar-color:#c4b5fd_transparent]">
            <div className="w-full max-w-md my-auto pb-4">
              {/* Mobile logo */}
              <div className="lg:hidden mb-6 text-center">
                <Link href="/" className="text-2xl font-extrabold text-slate-900">Coding<span className="text-purple-600">Kida</span></Link>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {!isSignup ? (
                  /* LOGIN FORM */
                  <motion.div key="login" initial={{ opacity: 0, rotateY: -90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: 90 }} transition={{ duration: 0.4, ease: "easeInOut" }}>
                    <div className="bg-white rounded-2xl p-8 lg:p-10 shadow-xl border border-slate-100">
                      <div className="text-center mb-8">
                        <h2 className="text-2xl font-extrabold text-slate-900 mb-1">Welcome back! 👋</h2>
                        <p className="text-slate-500 text-sm">Log in to continue your learning journey</p>
                      </div>

                      {notice && !error && <div role="status" className="bg-green-50 border border-green-200 text-green-700 text-sm px-4 py-3 rounded-xl mb-4">{notice}</div>}
                      {error && <div className="bg-red-50 border border-red-200 text-red-600 text-sm px-4 py-3 rounded-xl mb-4">⚠️ {error}</div>}

                      <form className="space-y-5" onSubmit={handleSubmit}>
                        <div>
                          <label className="text-sm font-semibold text-slate-700 block mb-1.5">Email</label>
                          <div className="relative">
                            <Mail size={16} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input type="email" name="email" autoComplete="username" placeholder="Enter your email" value={email} onChange={e => setEmail(e.target.value)}
                              className={`w-full bg-slate-50 border ${error && !email ? "border-red-400" : "border-slate-200"} focus:border-purple-500 rounded-xl pl-11 pr-4 py-3.5 text-slate-900 text-sm outline-none transition-colors placeholder:text-slate-400`} />
                          </div>
                        </div>
                        <div>
                          <label className="flex justify-between text-sm font-semibold text-slate-700 mb-1.5">
                            Password
                            <button type="button" onClick={() => setShowForgot(true)} className="text-purple-600 font-medium hover:text-purple-700 transition-colors text-xs">Forgot password?</button>
                          </label>
                          <div className="relative">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"><rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                            <input type={showPassword ? "text" : "password"} name="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)}
                              className={`w-full bg-slate-50 border ${error && !password ? "border-red-400" : "border-slate-200"} focus:border-purple-500 rounded-xl pl-11 pr-11 py-3.5 text-slate-900 text-sm outline-none transition-colors placeholder:text-slate-400`} />
                            <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-purple-600 transition-colors">
                              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>
                        <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-600">
                          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-4 w-4 accent-purple-600" />
                          Remember me
                        </label>
                        <motion.button type="submit" disabled={loading}
                          whileHover={!loading ? { scale: 1.02 } : {}} whileTap={!loading ? { scale: 0.97 } : {}}
                          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-white text-sm transition-all duration-200 disabled:opacity-50 bg-purple-600 hover:bg-purple-700 shadow-lg shadow-purple-200">
                          {loading ? <><motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Loader2 size={16} /></motion.div> Logging in...</> : <>Log In <span className="ml-1">→</span></>}
                        </motion.button>
                      </form>

                      {/* Divider */}
                      <div className="flex items-center gap-3 my-4">
                        <div className="flex-1 h-px bg-slate-200" />
                        <span className="text-slate-400 text-xs font-medium">or login with email OTP</span>
                        <div className="flex-1 h-px bg-slate-200" />
                      </div>

                      {/* OTP Login */}
                      <div>
                        {!otpSent ? (
                          <div className="space-y-3">
                            <input type="email" placeholder="Enter your email for OTP" value={otpEmail} onChange={e => setOtpEmail(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 focus:border-purple-500 rounded-xl px-4 py-3 text-slate-900 text-sm outline-none transition-colors placeholder:text-slate-400" />
                            {otpMsg && <p className={`text-xs px-3 py-2 rounded-lg ${otpMsgType === 'error' ? 'text-red-500 bg-red-50' : 'text-green-600 bg-green-50'}`}>{otpMsg}</p>}
                            <button type="button" disabled={otpLoading} onClick={async () => {
                              if (!otpEmail.trim() || !otpEmail.includes('@')) { setOtpMsg('Please enter a valid email.'); setOtpMsgType('error'); return; }
                              setOtpLoading(true); setOtpMsg('');
                              try {
                                const res = await fetch('/api/auth/send-otp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: otpEmail.trim() }) });
                                const data = await res.json();
                                if (data.success) { setOtpSent(true); setOtpMsg('OTP sent to ' + otpEmail + '. Check your inbox.'); setOtpMsgType('success'); }
                                else { setOtpMsg(data.message || 'Failed to send OTP.'); setOtpMsgType('error'); }
                              } catch { setOtpMsg('Network error.'); setOtpMsgType('error'); }
                              setOtpLoading(false);
                            }}
                              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-purple-600 text-sm bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-all">
                              {otpLoading ? 'Sending...' : '📧 Send OTP'}
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-3">
                            <p className="text-xs text-green-600 bg-green-50 px-3 py-2 rounded-lg">OTP sent to {otpEmail}</p>
                            <input type="text" placeholder="Enter 6-digit OTP" maxLength={6} value={otpCode} onChange={e => setOtpCode(e.target.value)}
                              className="w-full bg-slate-50 border border-slate-200 focus:border-purple-500 rounded-xl px-4 py-3 text-slate-900 text-sm outline-none text-center tracking-[8px] font-bold text-lg" />
                            {otpMsg && otpMsgType === 'error' && <p className="text-xs text-red-500 bg-red-50 px-3 py-2 rounded-lg">{otpMsg}</p>}
                            <button type="button" disabled={otpLoading} onClick={async () => {
                              if (!otpCode.trim() || otpCode.length !== 6) { setOtpMsg('Enter the 6-digit code.'); setOtpMsgType('error'); return; }
                              setOtpLoading(true); setOtpMsg('');
                              try {
                                // Device limit: the code is still valid, so the student picks a device and the same code signs in here.
                                const data = await signInWithDeviceChoice(async (replaceDeviceId) => {
                                  const d = await fetch('/api/auth/verify-otp', {
                                    method: 'POST', headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({ email: otpEmail.trim(), otp: otpCode.trim(), device: getWebDevice(), replaceDeviceId }),
                                  }).then((r) => r.json());
                                  return !d.success && d.code === 'DEVICE_LIMIT' ? { limit: d as DeviceLimitData } : { done: d };
                                }, askDevice);
                                if (!data) { setOtpMsg('Sign-in cancelled. This account is already signed in on the maximum number of devices.'); setOtpMsgType('error'); setOtpLoading(false); return; }
                                if (data.success && data.token) {
                                  localStorage.setItem('token', data.token);
                                  localStorage.setItem('userEmail', data.user.email || '');
                                  localStorage.setItem('user', JSON.stringify({ ...data.user, loginMethod: 'otp' }));
                                  window.location.href = (await consentBlocked(data.token)) ? '/parent-consent' : '/dashboard';
                                } else { setOtpMsg(data.message || 'Invalid OTP.'); setOtpMsgType('error'); }
                              } catch { setOtpMsg('Network error.'); setOtpMsgType('error'); }
                              setOtpLoading(false);
                            }}
                              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-white text-sm bg-purple-600 hover:bg-purple-700 transition-all">
                              {otpLoading ? 'Verifying...' : '✓ Verify OTP'}
                            </button>
                            <button type="button" onClick={() => { setOtpSent(false); setOtpCode(''); setOtpMsg(''); }}
                              className="w-full text-center text-xs text-slate-400 hover:text-slate-600 py-1">
                              Cancel — use password login
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="text-center text-slate-500 text-sm mt-5">
                        New user?{" "}<button onClick={() => { setIsSignup(true); setError(""); }} className="text-purple-600 font-semibold hover:underline">Sign up</button>
                      </p>
                    </div>
                  </motion.div>
                ) : (
                  /* SIGNUP FORM */
                  <motion.div key="signup" initial={{ opacity: 0, rotateY: 90 }} animate={{ opacity: 1, rotateY: 0 }} exit={{ opacity: 0, rotateY: -90 }} transition={{ duration: 0.4, ease: "easeInOut" }}>
                    <div className="bg-white rounded-2xl p-8 lg:p-10 shadow-xl border border-slate-100">
                      <div className="text-center mb-6">
                        <h2 className="text-2xl font-extrabold text-slate-900 mb-1">Create your account 🚀</h2>
                        <p className="text-slate-500 text-sm">It takes about a minute.</p>
                      </div>

                      <form className="space-y-4" onSubmit={handleSignup} noValidate>
                        <div>
                          <label htmlFor="signup-name" className="text-sm font-semibold text-slate-700 block mb-1.5">Full Name</label>
                          <input id="signup-name" type="text" placeholder="Rahul Sharma" value={signupName} onChange={e => setSignupName(e.target.value)}
                            aria-invalid={signupField === "name"} className={fieldClass("name")} />
                        </div>
                        <div>
                          <label htmlFor="signup-email" className="text-sm font-semibold text-slate-700 block mb-1.5">Email</label>
                          <input id="signup-email" type="email" placeholder="you@example.com" value={signupEmail} onChange={e => setSignupEmail(e.target.value)}
                            aria-invalid={signupField === "email"} className={fieldClass("email")} />
                        </div>
                        <div>
                          <label htmlFor="signup-mobile" className="text-sm font-semibold text-slate-700 block mb-1.5">Mobile Number</label>
                          <input id="signup-mobile" type="tel" placeholder="+91 98765 43210" value={signupMobile} onChange={e => setSignupMobile(e.target.value)}
                            aria-invalid={signupField === "mobile"} className={fieldClass("mobile")} />
                        </div>
                        <div>
                          <label htmlFor="signup-password" className="text-sm font-semibold text-slate-700 block mb-1.5">Password</label>
                          <div className="relative">
                            <input id="signup-password" type={showSignupPassword ? "text" : "password"} placeholder="Min. 8 characters" value={signupPassword} onChange={e => setSignupPassword(e.target.value)}
                              aria-invalid={signupField === "password"} className={`${fieldClass("password")} pr-11`} />
                            <button type="button" onClick={() => setShowSignupPassword(!showSignupPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-purple-600 transition-colors">
                              {showSignupPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                            </button>
                          </div>
                        </div>
                        <SignupExtraFields
                          badField={signupField}
                          dob={signupDob} setDob={setSignupDob}
                          studentClass={studentClass} setStudentClass={setStudentClass}
                          school={school} setSchool={setSchool}
                          agreed={agreed} setAgreed={setAgreed}
                          parentName={parentName} setParentName={setParentName}
                          parentEmail={parentEmail} setParentEmail={setParentEmail}
                          parentPhone={parentPhone} setParentPhone={setParentPhone}
                        />
                        {signupError && (
                          <div id="signup-error-box" role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
                            ⚠️ {signupError}
                            {signupField === "email" && /already registered/i.test(signupError) && (
                              <button type="button" onClick={() => { setEmail(signupEmail.trim()); setIsSignup(false); setSignupError(""); setSignupField(null); }}
                                className="block mt-1.5 text-xs font-semibold text-purple-700 hover:underline">Log in with this email →</button>
                            )}
                          </div>
                        )}
                        <motion.button type="submit" disabled={signupLoading}
                          whileHover={!signupLoading ? { scale: 1.02 } : {}} whileTap={!signupLoading ? { scale: 0.97 } : {}}
                          className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-white text-sm transition-all duration-200 disabled:opacity-50 bg-purple-600 hover:bg-purple-700 shadow-lg shadow-purple-200">
                          {signupLoading ? <><motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}><Loader2 size={16} /></motion.div> Creating account...</> : "Create Account"}
                        </motion.button>
                      </form>

                      {/* Divider */}
                      <div className="flex items-center gap-3 my-4">
                        <div className="flex-1 h-px bg-slate-200" />
                        <span className="text-slate-400 text-xs font-medium">or sign up with email OTP</span>
                        <div className="flex-1 h-px bg-slate-200" />
                      </div>

                      {/* OTP Signup */}
                      <button type="button" onClick={() => { setIsSignup(false); setOtpEmail(''); setOtpSent(false); setOtpCode(''); }}
                        className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-purple-600 text-sm bg-purple-50 hover:bg-purple-100 border border-purple-200 transition-all">
                        📧 Sign up with OTP instead
                      </button>

                      <p className="text-center text-slate-500 text-sm mt-5">
                        Already have account?{" "}<button onClick={() => { setIsSignup(false); setSignupError(""); }} className="text-purple-600 font-semibold hover:underline">Log in</button>
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="border-t border-slate-100 py-4 px-6 flex items-center justify-between text-xs text-slate-400">
          <span>© 2024 CodingKida. All rights reserved.</span>
          <div className="flex gap-6">
            <Link href="/privacy" className="hover:text-slate-600 transition-colors">Privacy Policy</Link>
            <Link href="/terms" className="hover:text-slate-600 transition-colors">Terms of Service</Link>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {showForgot && <ForgotPasswordModal onClose={() => setShowForgot(false)} />}
      </AnimatePresence>
      {deviceDialog}
    </>
  );
}

export default function Login() {
  return (<Suspense><LoginForm /></Suspense>);
}
