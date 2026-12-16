"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";

/**
 * Public page where a parent or guardian switches chat on or off for their child.
 * Without ?token: the parent enters the child's email and gets a link by email.
 * With ?token: the parent sees the setting and can change it. No login is needed.
 */
export default function ParentControlsPage() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [child, setChild] = useState("");
  const [chatDisabled, setChatDisabled] = useState<boolean | null>(null);
  const [reportsOn, setReportsOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  const post = async (body: object) => {
    const res = await fetch("/api/parent/controls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error(data.message || "Something went wrong.");
    return data;
  };

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("token");
    setToken(t);
    setReady(true);
    if (t) {
      post({ action: "get", token: t })
        .then((d) => { setChild(d.child || "your child"); setChatDisabled(!!d.chatDisabled); setReportsOn(!!d.reportsOn); })
        .catch((e) => setError((e as Error).message));
    }
  }, []);

  const requestLink = async () => {
    setBusy(true); setError("");
    try { await post({ action: "request", email: email.trim() }); setSent(true); }
    catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const change = async (off: boolean) => {
    setBusy(true); setError(""); setSaved("");
    try {
      const d = await post({ action: "set", token, chatDisabled: off });
      setChatDisabled(!!d.chatDisabled);
      setSaved(off ? "Chat is now off." : "Chat is now on.");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const changeReports = async (on: boolean) => {
    setBusy(true); setError(""); setSaved("");
    try {
      const d = await post({ action: "setReports", token, on });
      setReportsOn(!!d.reportsOn);
      setSaved(on ? "Weekly reports are now on." : "Weekly reports are now off.");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-white pt-24 pb-16 px-4">
        <div className="max-w-xl mx-auto">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Parent controls</h1>
          <p className="text-slate-600 text-sm mb-6">
            For parents and legal guardians. You can switch off chat for your child (the lesson chat and the live-class chat,
            where students can see each other&apos;s messages), and start or stop the weekly progress report (by email and on WhatsApp).
            Lessons, live classes and Codo AI help keep working.
          </p>

          {!ready ? null : !token ? (
            sent ? (
              <div className="rounded-2xl border border-green-300 bg-green-50 p-5 text-sm text-green-900">
                If that email has a CodingKida account with a parent email on file, we sent a link to the parent email.
                Open it within 30 minutes.
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
                <label className="block text-sm text-slate-700">
                  Your child&apos;s CodingKida email
                  <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" placeholder="child@example.com"
                    className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-purple-500" />
                </label>
                <p className="text-xs text-slate-500">We email a link to the parent email saved on the account.</p>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button onClick={requestLink} disabled={busy || !email.includes("@")}
                  className="w-full py-3 rounded-xl bg-purple-600 disabled:opacity-50 text-white text-sm font-semibold">
                  {busy ? "Sending…" : "Email me the link"}
                </button>
              </div>
            )
          ) : (
            <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
              {chatDisabled === null && !error && <p className="text-sm text-slate-500">Loading…</p>}
              {chatDisabled !== null && (
                <>
                  <p className="text-sm text-slate-700">
                    Chat for <b>{child}</b> is now <b>{chatDisabled ? "OFF" : "ON"}</b>.
                  </p>
                  <button onClick={() => change(!chatDisabled)} disabled={busy}
                    className={`w-full py-3 rounded-xl text-white text-sm font-semibold disabled:opacity-50 ${chatDisabled ? "bg-green-600" : "bg-red-600"}`}>
                    {busy ? "Saving…" : chatDisabled ? "Turn chat on" : "Turn chat off"}
                  </button>
                </>
              )}
              {reportsOn !== null && (
                <div className="border-t border-slate-200 pt-4 space-y-3">
                  <p className="text-sm text-slate-700">
                    Weekly progress report (email and WhatsApp) is <b>{reportsOn ? "ON" : "OFF"}</b>.
                  </p>
                  <button onClick={() => changeReports(!reportsOn)} disabled={busy}
                    className={`w-full py-3 rounded-xl text-white text-sm font-semibold disabled:opacity-50 ${reportsOn ? "bg-red-600" : "bg-green-600"}`}>
                    {busy ? "Saving…" : reportsOn ? "Stop weekly reports" : "Start weekly reports"}
                  </button>
                  {!reportsOn && (
                    <p className="text-xs text-slate-500">Reports are only sent to the parent email and WhatsApp number that were verified with a code.</p>
                  )}
                </div>
              )}
              {saved && <p className="text-sm text-green-700">{saved}</p>}
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          )}

          <p className="mt-6 text-xs text-slate-500">
            Want to stop all use of CodingKida? <Link className="underline" href="/parent/withdraw-consent">Withdraw consent</Link>.
          </p>
        </div>
      </main>
    </>
  );
}
