"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Trophy } from "lucide-react";
import Navbar from "@/components/Navbar";

type Entry = {
  id: string; studentName: string; studentClass: string; parentName: string; parentPhone: string; email: string;
  score: number; total: number; timeTakenMs: number; createdAt: string;
  rank: number | null; parentVerified: boolean; tied: boolean;
};

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
/** 42315 → "42.315 s" (milliseconds kept: the time decides ties). */
const fmtMs = (ms: number) => `${(ms / 1000).toFixed(3)} s`;

/** Laptop contest puzzle (/puzzle): every entry, ranked by correct answers then time (ms). */
export default function PuzzleEntriesAdmin() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [total, setTotal] = useState(0);
  const [perfect, setPerfect] = useState(0);
  const [sort, setSort] = useState<"rank" | "newest">("rank");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const limit = 50;

  const load = useCallback(async () => {
    setLoading(true); setError("");
    const token = localStorage.getItem("token");
    if (!token) { router.push("/admin/login"); return; }
    try {
      const res = await fetch(`/api/admin/puzzle-entries?sort=${sort}&page=${page}&limit=${limit}`, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401 || res.status === 403) { router.push("/admin/login"); return; }
      const d = await res.json();
      if (!d.success) throw new Error(d.message || "Failed to load.");
      setEntries(d.entries || []); setTotal(d.total || 0); setPerfect(d.perfect || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load entries.");
    } finally { setLoading(false); }
  }, [sort, page, router]);

  useEffect(() => { load(); }, [load]);

  const downloadCSV = () => {
    const header = ["Rank", "Student", "Class", "Score", "Time (ms)", "Parent name", "Parent phone", "Parent verified", "Tied", "Email", "Submitted"].join(",");
    const rows = entries.map((r) =>
      [r.rank ?? "", r.studentName, r.studentClass, `${r.score}/${r.total}`, r.timeTakenMs, r.parentName, r.parentPhone,
        r.parentVerified ? "Yes" : "No", r.tied ? "Yes" : "No", r.email, fmtDate(r.createdAt)]
        .map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","));
    const blob = new Blob([[header, ...rows].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `puzzle-entries-${sort}-page${page}-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#0f0f1a] px-4 pb-16 pt-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="flex items-center gap-2 text-2xl font-black text-white"><Trophy size={22} className="text-[#FBBF24]" /> Laptop puzzle contest — entries</h1>
              <p className="mt-0.5 text-sm text-[#9CA3AF]">From /puzzle (QR code). Ranked by correct answers, then least time in milliseconds. Exact ties get one more challenge.</p>
            </div>
            <div className="flex gap-2">
              <button onClick={load} className="flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-sm font-bold text-white transition hover:bg-white/15"><RefreshCw size={14} /> Refresh</button>
              <button onClick={downloadCSV} disabled={entries.length === 0} className="flex items-center gap-2 rounded-xl bg-[#6D28D9] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#5B21B6] disabled:opacity-50"><Download size={14} /> Export CSV</button>
            </div>
          </div>

          <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[
              { label: "Total entries", value: total, icon: "🧑‍🎓" },
              { label: "All answers correct", value: perfect, icon: "🏆" },
              { label: "Top time", value: sort === "rank" && page === 1 && entries[0] ? fmtMs(entries[0].timeTakenMs) : "—", icon: "⏱" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl border border-white/10 bg-white/5 p-4">
                <div className="text-2xl">{s.icon}</div>
                <div className="mt-1 text-xl font-black text-white">{s.value}</div>
                <div className="text-xs text-[#9CA3AF]">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-[#9CA3AF]">Order:</span>
            {(["rank", "newest"] as const).map((s) => (
              <button key={s} onClick={() => { setSort(s); setPage(1); }}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${sort === s ? "bg-[#6D28D9] text-white" : "bg-white/10 text-[#D1D5DB] hover:bg-white/15"}`}>
                {s === "rank" ? "🏆 Rank" : "🕒 Newest"}
              </button>
            ))}
          </div>

          {error && <div className="mb-4 rounded-2xl border border-red-500/40 bg-red-900/30 px-5 py-4 text-sm text-red-300">{error}</div>}

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-white/5">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-white/10 text-xs uppercase tracking-wide text-[#9CA3AF]">
                    {["#", "Student", "Class", "Score", "Time", "Parent name", "Parent phone", "Parent", "Submitted"].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr><td colSpan={9} className="px-5 py-12 text-center text-[#9CA3AF]">Loading…</td></tr>
                  ) : entries.length === 0 ? (
                    <tr><td colSpan={9} className="px-5 py-12 text-center text-[#9CA3AF]">No entries yet.</td></tr>
                  ) : entries.map((r, i) => (
                    <tr key={r.id} className="border-b border-white/5 transition hover:bg-white/5">
                      <td className="px-4 py-3 text-[#6B7280]">{r.rank ?? (page - 1) * limit + i + 1}</td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-white">{r.studentName || "—"}</div>
                        <div className="text-xs text-[#6B7280]">{r.email}</div>
                      </td>
                      <td className="px-4 py-3 text-[#D1D5DB]">{r.studentClass || "—"}</td>
                      <td className="px-4 py-3"><span className={`rounded-full px-3 py-1 text-xs font-black ${r.score === r.total ? "bg-green-900/40 text-green-300" : "bg-white/10 text-[#D1D5DB]"}`}>{r.score}/{r.total}</span></td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[#D1D5DB]">
                        {fmtMs(r.timeTakenMs)}
                        {r.tied && <span className="ml-2 rounded-full bg-amber-900/40 px-2 py-0.5 font-sans text-xs font-bold text-amber-300" title="Same score and same time as another entry: tie-break challenge">TIE</span>}
                      </td>
                      <td className="px-4 py-3 text-[#D1D5DB]">{r.parentName || "—"}</td>
                      <td className="px-4 py-3 text-[#D1D5DB]">{r.parentPhone || "—"}</td>
                      <td className="px-4 py-3">{r.parentVerified ? <span className="text-xs font-bold text-green-300">✓ Verified</span> : <span className="text-xs font-bold text-amber-300">Pending</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#9CA3AF]">{fmtDate(r.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-white/10 px-5 py-3">
                <span className="text-xs text-[#9CA3AF]">Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}</span>
                <div className="flex gap-2">
                  <button disabled={page === 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white transition hover:bg-white/15 disabled:opacity-40">← Prev</button>
                  <span className="rounded-lg bg-[#6D28D9] px-3 py-1.5 text-sm font-bold text-white">{page} / {totalPages}</span>
                  <button disabled={page === totalPages} onClick={() => setPage((p) => p + 1)} className="rounded-lg bg-white/10 px-3 py-1.5 text-sm text-white transition hover:bg-white/15 disabled:opacity-40">Next →</button>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </>
  );
}
