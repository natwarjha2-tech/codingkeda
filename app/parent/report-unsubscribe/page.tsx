"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";

/**
 * Opened from "Stop weekly reports" in a weekly report email. Opening the page
 * changes nothing (mail scanners open links too); the parent presses the button.
 */
export default function ReportUnsubscribePage() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setToken(new URLSearchParams(window.location.search).get("token"));
    setReady(true);
  }, []);

  const stop = async () => {
    if (!token) return;
    setBusy(true); setError("");
    try {
      const res = await fetch(`/api/parent/report-unsubscribe?token=${encodeURIComponent(token)}`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.message || "Something went wrong.");
      setDone(data.child || "your child");
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-white pt-24 pb-16 px-4">
        <div className="max-w-xl mx-auto">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Stop weekly reports</h1>
          <p className="text-slate-600 text-sm mb-6">
            This stops the weekly progress report for your child, by email and on WhatsApp. Learning on CodingKida is not affected.
          </p>

          {!ready ? null : !token ? (
            <p className="text-sm text-red-600">This link is not valid. Use the <Link className="underline" href="/parent/controls">parent controls page</Link> instead.</p>
          ) : done ? (
            <div className="rounded-2xl border border-green-300 bg-green-50 p-5 text-sm text-green-900">
              Weekly reports for <b>{done}</b> are now off. You can switch them on again on the{" "}
              <Link className="underline" href="/parent/controls">parent controls page</Link>.
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
              <button onClick={stop} disabled={busy}
                className="w-full py-3 rounded-xl bg-red-600 disabled:opacity-50 text-white text-sm font-semibold">
                {busy ? "Saving…" : "Stop weekly reports"}
              </button>
              {error && <p className="text-sm text-red-600">{error}</p>}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
