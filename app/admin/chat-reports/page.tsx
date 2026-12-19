"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Loader2 } from "lucide-react";
import Navbar from "@/components/Navbar";

interface Owner {
  id: string; name: string; email: string; accountType: string;
  parent: { name: string; email: string; phone: string } | null;
}
interface Case {
  key: string; kind: "live" | "lesson" | "codo"; messageId: string; severity: "critical" | "high" | "normal";
  status: string; reportCount: number; snapshotText: string | null; senderRole: string | null;
  reasons: { label: string; count: number }[]; notes: string[];
  firstAt: string; lastAt: string; action: string | null; actionNote: string | null; reviewedAt: string | null;
  owner: Owner | null; removed: boolean;
}
interface Mute { id: string; userId: string; scope: string; until: string; reason: string; name: string; email: string }

const fmt = (iso: string) => new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const SEV: Record<string, string> = {
  critical: "bg-red-600/30 text-red-200 border-red-500/50",
  high: "bg-amber-600/30 text-amber-200 border-amber-500/50",
  normal: "bg-slate-600/30 text-slate-200 border-slate-500/50",
};
const TABS = ["open", "reviewed", "dismissed"] as const;

export default function ChatReportsPage() {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [status, setStatus] = useState<(typeof TABS)[number]>("open");
  const [cases, setCases] = useState<Case[]>([]);
  const [mutes, setMutes] = useState<Mute[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");
  const [note, setNote] = useState<Record<string, string>>({});

  useEffect(() => {
    setToken(localStorage.getItem("token") || "");
    try { setAllowed(JSON.parse(localStorage.getItem("user") || "{}").role === "super-admin"); }
    catch { setAllowed(false); }
  }, []);

  const api = useCallback(async (path: string, init?: RequestInit) => {
    const res = await fetch(path, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, ...(init?.headers || {}) } });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || json.success === false) throw new Error(json.message || `Request failed (${res.status})`);
    return json;
  }, [token]);

  const load = useCallback(async () => {
    if (!token || !allowed) return;
    setBusy(true); setError("");
    try {
      const r = await api(`/api/admin/chat-reports?status=${status}`);
      setCases(r.cases); setMutes(r.mutes);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }, [api, token, allowed, status]);

  useEffect(() => { void load(); }, [load]);

  const review = async (c: Case, s: "reviewed" | "dismissed", extra: Record<string, unknown> = {}) => {
    setBusy(true); setError(""); setMsg("");
    try {
      await api("/api/admin/chat-reports", {
        method: "PATCH",
        body: JSON.stringify({ op: "review", kind: c.kind, messageId: c.messageId, status: s, actionNote: note[c.key] ?? "", ...extra }),
      });
      setMsg("Saved.");
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const restore = async (c: Case) => {
    if (!window.confirm("Show this message in the chat again?")) return;
    setBusy(true); setError(""); setMsg("");
    try {
      await api("/api/admin/chat-reports", { method: "PATCH", body: JSON.stringify({ op: "restore", kind: c.kind, messageId: c.messageId }) });
      setMsg("The message is visible again.");
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  const lift = async (m: Mute) => {
    if (!window.confirm(`Turn ${m.name || "this student"}'s chat back on?`)) return;
    setBusy(true); setError(""); setMsg("");
    try {
      await api("/api/admin/chat-reports", { method: "PATCH", body: JSON.stringify({ op: "lift", restrictionId: m.id }) });
      setMsg("Chat turned back on.");
      await load();
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  };

  if (allowed === false) {
    return (
      <div className="min-h-screen bg-[#0f0f1a] text-white"><Navbar />
        <p className="p-10 text-center text-slate-400">Only super-admins can open this page.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0f0f1a] text-white">
      <Navbar />
      <div className="max-w-3xl mx-auto px-4 pt-24 pb-16">
        <button onClick={() => router.push("/admin/dashboard")} className="flex items-center gap-2 text-slate-400 hover:text-white text-sm mb-6">
          <ArrowLeft size={16} /> Back to dashboard
        </button>
        <h1 className="text-2xl font-bold mb-1">Chat reports</h1>
        <p className="text-slate-400 text-sm mb-6">
          Messages that students reported in lesson chat and live classes. Review every report within 24 hours; critical ones first.
          This page shows a child&apos;s message and the parent&apos;s contact details. Do not share it.
        </p>

        <div className="flex gap-2 mb-4">
          {TABS.map((t) => (
            <button key={t} onClick={() => setStatus(t)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold capitalize ${status === t ? "bg-purple-500/20 text-purple-300 border border-purple-500/30" : "text-slate-400 bg-white/5"}`}>
              {t}
            </button>
          ))}
          {busy && <Loader2 size={18} className="animate-spin text-purple-400 self-center" />}
        </div>

        {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
        {msg && <p className="mb-4 text-sm text-green-400">{msg}</p>}

        {mutes.length > 0 && (
          <div className="mb-6 rounded-2xl border border-white/10 p-4">
            <p className="text-sm font-bold mb-2">Chats turned off right now</p>
            <ul className="space-y-2">
              {mutes.map((m) => (
                <li key={m.id} className="flex items-center gap-3 text-xs text-slate-300">
                  <span className="flex-1">{m.name || "(no name)"} · {m.email} · {m.scope === "all" ? "all chats" : `${m.scope} chat`} · until {fmt(m.until)}</span>
                  <button onClick={() => lift(m)} disabled={busy} className="px-3 py-1.5 rounded-lg border border-green-500/40 text-green-300 disabled:opacity-50">Turn on</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!busy && cases.length === 0 && <p className="text-sm text-slate-400">No {status} reports.</p>}

        <div className="space-y-4">
          {cases.map((c) => (
            <div key={c.key} className="rounded-2xl border border-white/10 bg-[#16213e] p-4">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className={`text-[11px] font-black uppercase px-2 py-0.5 rounded border ${SEV[c.severity]}`}>{c.severity}</span>
                <span className="text-xs text-slate-300">{c.reportCount} report{c.reportCount === 1 ? "" : "s"}</span>
                {c.removed && <span className="text-[11px] font-bold px-2 py-0.5 rounded border border-red-500/40 text-red-300">Removed from chat</span>}
                <span className="text-xs text-slate-500">{c.kind === "live" ? "Live class chat" : c.kind === "codo" ? "Codo (AI) answer" : "Lesson chat"} · first {fmt(c.firstAt)} · last {fmt(c.lastAt)}</span>
              </div>

              <div className="rounded-lg bg-black/30 p-3 text-sm whitespace-pre-wrap break-words">
                {c.snapshotText ?? "(the copy of this message was deleted after 90 days)"}
              </div>

              <p className="mt-3 text-xs text-slate-400">
                <b className="text-slate-200">Owner:</b> {c.owner ? `${c.owner.name || "(no name)"} · ${c.owner.email}` : "unknown"}
                {c.senderRole ? ` · ${c.senderRole}` : ""}{c.owner ? ` · ${c.owner.accountType}` : ""}
              </p>
              {c.owner?.parent && (
                <p className="text-xs text-slate-400">
                  <b className="text-slate-200">Parent:</b> {c.owner.parent.name || "-"} · {c.owner.parent.email || "-"} · {c.owner.parent.phone || "-"}
                </p>
              )}
              <p className="mt-1 text-xs text-slate-400"><b className="text-slate-200">Reasons:</b> {c.reasons.map((r) => `${r.label} (${r.count})`).join(", ")}</p>
              {c.notes.length > 0 && (
                <ul className="mt-1 text-xs text-slate-400 list-disc pl-5">{c.notes.map((n, i) => <li key={i}>{n}</li>)}</ul>
              )}

              {c.status === "open" ? (
                <div className="mt-3 space-y-2">
                  <input value={note[c.key] ?? ""} maxLength={500} onChange={(e) => setNote({ ...note, [c.key]: e.target.value })}
                    placeholder="Note for the record (what you decided and why)"
                    className="w-full px-3 py-2 rounded-lg bg-[#0f0f1a] border border-white/10 text-sm outline-none focus:border-purple-500" />
                  <div className="flex flex-wrap gap-2">
                    <button onClick={() => review(c, "reviewed", { action: "warned" })} disabled={busy}
                      className="px-3 py-2 rounded-lg bg-amber-600/30 text-amber-100 text-xs font-semibold disabled:opacity-50">Reviewed: warned</button>
                    <button onClick={() => review(c, "reviewed", { action: "no_action" })} disabled={busy}
                      className="px-3 py-2 rounded-lg bg-white/10 text-xs font-semibold disabled:opacity-50">Reviewed: no action</button>
                    <button onClick={() => review(c, "dismissed")} disabled={busy}
                      className="px-3 py-2 rounded-lg bg-white/10 text-xs font-semibold disabled:opacity-50">Dismiss</button>
                    {!c.removed && c.kind !== "codo" && (
                      <button onClick={() => window.confirm("Remove this message from the chat for everyone?") && review(c, "reviewed", { removeMessage: true })} disabled={busy}
                        className="px-3 py-2 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold disabled:opacity-50">Remove message</button>
                    )}
                    {c.senderRole === "student" && [1, 7, 30].map((d) => (
                      <button key={d} onClick={() => window.confirm(`Turn this student's chat off for ${d} day${d === 1 ? "" : "s"}${c.removed ? "" : " and remove the message"}?`) && review(c, "reviewed", { removeMessage: !c.removed, mute: { days: d, scope: "all" } })} disabled={busy}
                        className="px-3 py-2 rounded-lg border border-red-500/40 text-red-300 text-xs font-semibold disabled:opacity-50">Mute chat {d}d</button>
                    ))}
                  </div>
                </div>
              ) : (
                <p className="mt-3 text-xs text-slate-400">
                  {c.status === "dismissed" ? "Dismissed" : "Reviewed"}{c.action ? ` · ${c.action.replace("_", " ")}` : ""}{c.reviewedAt ? ` · ${fmt(c.reviewedAt)}` : ""}{c.actionNote ? ` · ${c.actionNote}` : ""}
                  {c.removed && (
                    <button onClick={() => restore(c)} disabled={busy} className="ml-3 px-2 py-1 rounded-lg border border-green-500/40 text-green-300 disabled:opacity-50">Show message again</button>
                  )}
                </p>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
