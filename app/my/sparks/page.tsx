"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, cacheRemove } from "../api";
import { PageHeader, Panel, fmtDateTime } from "@/components/my/ui";

type Pack = { id: string; sparks: number; price: number; label: string; tag?: string };
type Tx = { id: string; type: string; sparks: number; balanceAfter: number; reason: string; createdAt: string };
type Status = {
  name: string; balance: number; freeLeftToday: number; dailyFree: number; canAsk: boolean; guest: boolean;
  packs: Pack[]; history?: Tx[];
};

declare global {
  interface Window {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    Razorpay: any;
  }
}

/**
 * Codo Sparks ⚡ — credits for asking Codo. Balance, today's free questions,
 * packs (Razorpay checkout on the website) and the spark history.
 * Sparks are separate from CK coins and can only be used to ask Codo.
 */
export default function SparksPage() {
  const [s, setS] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(() => {
    api("/api/sparks?history=1").then(setS).catch(() => setMsg({ ok: false, text: "Could not load your Codo Sparks." }));
  }, []);
  useEffect(load, [load]);

  // Opened from the desktop app's "Buy" button (/my/sparks?buy=<packId>): start that pack's
  // payment straight away, so the student doesn't have to click Buy a second time.
  const autoBuyDone = useRef(false);
  useEffect(() => {
    if (!s || s.guest || autoBuyDone.current) return;
    const id = new URLSearchParams(window.location.search).get("buy");
    const pack = id ? s.packs.find((p) => p.id === id) : undefined;
    if (!pack) return;
    autoBuyDone.current = true;
    window.history.replaceState(null, "", window.location.pathname); // a refresh must not open it again
    let tries = 0;
    const start = () => {
      if (window.Razorpay) { void buy(pack); return; }
      if (++tries < 40) setTimeout(start, 250); // the payment script may still be loading (up to 10 s)
      else setMsg({ ok: false, text: "The payment window could not load. Please press Buy again." });
    };
    start();
    // buy() reads the latest state when it runs; it only needs to start once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s]);

  /** After payment: the webhook adds the sparks; check a few times until they arrive. */
  const waitForSparks = (before: number) => {
    let tries = 0;
    const tick = async () => {
      tries++;
      try {
        const d: Status = await api("/api/sparks?history=1");
        setS(d);
        if (d.balance > before) { setMsg({ ok: true, text: "🎉 Your Codo Sparks have been added!" }); return; }
      } catch { /* keep trying */ }
      if (tries < 20) setTimeout(tick, 3000);
      else setMsg({ ok: true, text: "Payment received. Your sparks will appear in a minute or two. You don't need to pay again." });
    };
    setTimeout(tick, 2000);
  };

  const buy = async (p: Pack) => {
    if (!s || busy) return;
    setMsg(null);
    setBusy(p.id);
    try {
      const o = await api("/api/payment/create-order", { method: "POST", json: { plan: "sparks", packId: p.id } });
      if (!window.Razorpay) throw new Error("The payment window could not load. Please refresh the page and try again.");
      const before = s.balance;
      const rz = new window.Razorpay({
        key: o.keyId,
        amount: o.amount * 100,
        currency: o.currency,
        name: "CodingKida",
        description: o.title,
        order_id: o.orderId,
        prefill: { name: o.userName, email: o.userEmail },
        theme: { color: "#7c3aed" },
        handler: () => {
          setBusy(null);
          cacheRemove("/api/student/orders");
          setMsg({ ok: true, text: "✅ Payment successful! Adding your sparks…" });
          waitForSparks(before);
        },
        modal: { ondismiss: () => setBusy(null) },
      });
      if (typeof rz.on === "function") rz.on("payment.failed", () => { setBusy(null); setMsg({ ok: false, text: "Payment did not go through. No sparks were charged. Please try again." }); });
      rz.open();
    } catch (e) {
      setBusy(null);
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Could not start the payment." });
    }
  };

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 pt-2">
      <PageHeader icon="⚡" back="/my/ai" title={<><span>Codo </span><span className="bg-gradient-to-r from-amber-300 to-pink-400 bg-clip-text text-transparent">Sparks</span></>}
        sub="Sparks let you ask Codo, your AI coding buddy." />

      {msg && (
        <div className={`rounded-2xl border px-4 py-3 text-sm font-semibold ${msg.ok ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200" : "border-red-400/30 bg-red-500/10 text-red-200"}`}>{msg.text}</div>
      )}

      {/* Balance */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-3xl border border-amber-400/25 bg-gradient-to-br from-amber-500/20 via-orange-500/10 to-transparent p-6">
          <div className="text-sm font-bold text-amber-200/80">Your sparks</div>
          <div className="mt-1 text-5xl font-black text-amber-300">{s ? s.balance : "–"} <span className="text-3xl">⚡</span></div>
          <div className="mt-2 text-xs text-slate-300">1 spark = 1 question to Codo</div>
        </div>
        <div className="rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-600/25 via-fuchsia-600/10 to-transparent p-6">
          <div className="text-sm font-bold text-violet-200/80">Free questions today</div>
          <div className="mt-1 text-5xl font-black text-violet-200">{s ? s.freeLeftToday : "–"}<span className="text-2xl text-violet-300/70"> / {s?.dailyFree ?? 0}</span></div>
          <div className="mt-2 text-xs text-slate-300">{s?.guest ? "Guests don't get daily free questions." : "Used first, before your sparks. Refills every night at 12 (India time)."}</div>
        </div>
      </section>

      {/* Packs */}
      {s?.guest ? (
        <Panel title="Want more questions?" icon="✨">
          <p className="text-sm text-slate-300">Sign up for free to get 100 Codo Sparks and 5 free questions every day.</p>
          <Link href="/signup" className="mt-3 inline-block rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-5 py-2.5 text-sm font-bold">Sign up free</Link>
        </Panel>
      ) : (
        <Panel title="Get more sparks" icon="🛒">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(s?.packs || []).map((p) => (
              <div key={p.id} className={`relative rounded-2xl border p-5 ${p.tag ? "border-amber-400/50 bg-amber-500/[0.07]" : "border-white/10 bg-white/[0.03]"}`}>
                {p.tag && <span className="absolute -top-2.5 right-4 rounded-full bg-gradient-to-r from-amber-400 to-orange-500 px-2.5 py-0.5 text-[11px] font-black text-[#431407]">{p.tag}</span>}
                <div className="text-sm font-bold text-slate-300">{p.label}</div>
                <div className="mt-1 text-3xl font-black text-amber-300">{p.sparks} ⚡</div>
                <div className="text-xs text-slate-400">{p.sparks} questions to Codo · ₹{(p.price / p.sparks).toFixed(2)} each</div>
                <button onClick={() => buy(p)} disabled={!!busy}
                  className="mt-4 w-full rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-4 py-2.5 text-sm font-extrabold disabled:opacity-60">
                  {busy === p.id ? "Opening payment…" : `Buy for ₹${p.price}`}
                </button>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-400">Sparks never expire. They can only be used to ask Codo and are separate from your CK coins. Please ask a parent before buying.</p>
        </Panel>
      )}

      {/* History */}
      <Panel title="Spark history" icon="🧾">
        {!s?.history?.length ? (
          <p className="text-sm text-slate-400">No spark activity yet.</p>
        ) : (
          <ul className="divide-y divide-white/[0.06]">
            {s.history.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="text-lg">{t.type === "PURCHASE" ? "🛒" : t.type === "BONUS" ? "🎁" : t.type === "REFUND" ? "↩️" : "💬"}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{t.reason}</span>
                  <span className="block text-xs text-slate-400">{fmtDateTime(t.createdAt)}</span>
                </span>
                <span className={`font-black ${t.sparks > 0 ? "text-emerald-300" : "text-slate-300"}`}>{t.sparks > 0 ? `+${t.sparks}` : t.sparks} ⚡</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
