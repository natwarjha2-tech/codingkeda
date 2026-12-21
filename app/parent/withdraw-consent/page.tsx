"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Navbar from "@/components/Navbar";

/**
 * Public page where a parent or guardian withdraws consent for their child (DPDP Act).
 *  - Without a link token: the parent types the child's CodingKida email and gets a link by email.
 *  - With ?token=...: the parent presses "Withdraw consent" to end it.
 * No login is needed, because the parent has no account.
 */
export default function WithdrawConsentPage() {
  const [token, setToken] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"form" | "sent" | "confirm" | "done">("form");
  const [child, setChild] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // ?embed=1 — opened from the mobile app: no site menu and no links into the rest of the
  // website (the app sells nothing, Google Play Payments policy).
  const [embed, setEmbed] = useState(false);

  useEffect(() => {
    setEmbed(new URLSearchParams(window.location.search).get("embed") === "1");
    const t = new URLSearchParams(window.location.search).get("token");
    if (t) {
      setToken(t);
      setStep("confirm");
    }
    setReady(true);
  }, []);

  const post = async (path: string, body: object) => {
    const res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.success === false) throw new Error(data.message || "Something went wrong.");
    return data;
  };

  const requestLink = async () => {
    setBusy(true);
    setError("");
    try {
      await post("/api/parent/withdraw/request", { email: email.trim() });
      setStep("sent");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      const d = await post("/api/parent/withdraw/confirm", { token });
      setChild(d.child || "your child");
      setStep("done");
    } catch (e) {
      setError((e as Error).message);
    }
    setBusy(false);
  };

  return (
    <>
      {!embed && <Navbar />}
      <main className={embed ? "min-h-screen bg-white py-8 px-4" : "min-h-screen bg-white pt-24 pb-16 px-4"}>
        <div className="max-w-xl mx-auto">
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Withdraw consent for your child</h1>
          <p className="text-slate-600 text-sm mb-6">
            For parents and legal guardians. When you withdraw consent, your child can no longer use lessons, Codo AI help,
            chat, live classes or the code editor, and we stop using their data for learning. This takes effect straight away.
            To delete the account and its data as well, write to{" "}
            <a className="text-purple-700 underline" href="mailto:codingkidaiscooking@gmail.com">codingkidaiscooking@gmail.com</a>.
          </p>

          {!ready ? null : step === "form" ? (
            <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
              <label className="block text-sm text-slate-700">
                Your child&apos;s CodingKida email
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  type="email"
                  placeholder="child@example.com"
                  className="mt-1 w-full rounded-xl border border-slate-200 p-3 text-sm outline-none focus:border-purple-500"
                />
              </label>
              <p className="text-xs text-slate-500">We email a link to the parent email saved on the account. It works for 30 minutes.</p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                onClick={requestLink}
                disabled={busy || !email.includes("@")}
                className="w-full py-3 rounded-xl bg-purple-600 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {busy ? "Sending…" : "Email me the link"}
              </button>
            </div>
          ) : step === "sent" ? (
            <div className="rounded-2xl border border-green-300 bg-green-50 p-5 text-sm text-green-900">
              If that email has a CodingKida account with a parent email on file, we sent a link to the parent email. Open it
              within 30 minutes. If nothing arrives, check spam or write to{" "}
              <a className="underline" href="mailto:codingkidaiscooking@gmail.com">codingkidaiscooking@gmail.com</a>.
            </div>
          ) : step === "confirm" ? (
            <div className="rounded-2xl border border-red-200 p-5 space-y-4">
              <p className="text-sm text-slate-700">Press the button to withdraw your consent for your child&apos;s CodingKida account.</p>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                onClick={confirm}
                disabled={busy}
                className="w-full py-3 rounded-xl bg-red-600 disabled:opacity-50 text-white text-sm font-semibold"
              >
                {busy ? "Working…" : "Withdraw consent"}
              </button>
              {!embed && <Link href="/" className="block text-center text-xs text-slate-500">Cancel</Link>}
            </div>
          ) : (
            <div className="rounded-2xl border border-green-300 bg-green-50 p-5 text-sm text-green-900">
              Consent withdrawn for <b>{child}</b>. They can no longer use CodingKida learning features. We emailed you a
              confirmation. To delete the account and data, write to{" "}
              <a className="underline" href="mailto:codingkidaiscooking@gmail.com">codingkidaiscooking@gmail.com</a>.
            </div>
          )}
        </div>
      </main>
    </>
  );
}
