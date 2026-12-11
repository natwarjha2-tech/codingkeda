"use client";
import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Users } from "lucide-react";
import Navbar from "@/components/Navbar";

type Registration = {
  id: string;
  name: string;
  email: string;
  phone: string;
  subject: string;
  createdAt: string;
};

const SUBJECTS = ["All", "C", "DSA", "Both", ""];

function subjectLabel(s: string) {
  if (!s) return "—";
  return s;
}

function fmt(iso: string) {
  return new Date(iso).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function LiveClassDemosAdmin() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [regs, setRegs] = useState<Registration[]>([]);
  const [total, setTotal] = useState(0);
  const [subject, setSubject] = useState("All");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const limit = 50;

  const fetchRegs = useCallback(async () => {
    setLoading(true);
    setError("");
    const token = localStorage.getItem("token");
    if (!token) { router.push("/admin/login"); return; }

    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (subject !== "All") params.set("subject", subject);

    try {
      const res = await fetch(`/api/admin/live-class-demos?${params}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401 || res.status === 403) { router.push("/admin/login"); return; }
      const data = await res.json();
      if (!data.success) throw new Error(data.message || "Failed to load.");
      setRegs(data.registrations || []);
      setTotal(data.total || 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load registrations.");
    } finally {
      setLoading(false);
    }
  }, [page, subject, router]);

  useEffect(() => { fetchRegs(); }, [fetchRegs]);

  // CSV download — client-side, no extra endpoint needed.
  const downloadCSV = () => {
    const header = ["Name", "Email", "Phone", "Subject", "Registered At"].join(",");
    const rows = regs.map((r) =>
      [r.name, r.email, r.phone || "", r.subject || "", fmt(r.createdAt)]
        .map((v) => `"${v.replace(/"/g, '""')}"`)
        .join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `demo-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <>
      <Navbar />
      <main className="min-h-screen bg-[#0f0f1a] pt-24 pb-16 px-4">
        <div className="max-w-6xl mx-auto">

          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-black text-white flex items-center gap-2">
                <Users size={22} className="text-[#A78BFA]" /> Live Class Demo Registrations
              </h1>
              <p className="text-[#9CA3AF] text-sm mt-0.5">
                Students who registered for the free Sunday demo via /live-classes
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={fetchRegs}
                className="flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2 text-sm font-bold text-white transition"
              >
                <RefreshCw size={14} /> Refresh
              </button>
              <button
                onClick={downloadCSV}
                disabled={regs.length === 0}
                className="flex items-center gap-2 rounded-xl bg-[#6D28D9] hover:bg-[#5B21B6] px-4 py-2 text-sm font-bold text-white transition disabled:opacity-50"
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
            {[
              { label: "Total Registered", value: total, icon: "🧑‍🎓" },
              { label: "C Programming", value: "—", icon: "💻" },
              { label: "DSA", value: "—", icon: "🌳" },
              { label: "Both", value: "—", icon: "🎯" },
            ].map((s) => (
              <div key={s.label} className="rounded-2xl bg-white/5 border border-white/10 p-4">
                <div className="text-2xl">{s.icon}</div>
                <div className="mt-1 text-xl font-black text-white">{s.value}</div>
                <div className="text-xs text-[#9CA3AF]">{s.label}</div>
              </div>
            ))}
          </div>

          {/* Filter */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <span className="text-sm text-[#9CA3AF] font-semibold">Filter by subject:</span>
            {SUBJECTS.map((s) => (
              <button
                key={s || "none"}
                onClick={() => { setSubject(s); setPage(1); }}
                className={`rounded-full px-4 py-1.5 text-sm font-bold transition ${
                  subject === s
                    ? "bg-[#6D28D9] text-white"
                    : "bg-white/10 text-[#D1D5DB] hover:bg-white/15"
                }`}
              >
                {s === "All" ? "All" : s === "" ? "Not specified" : s}
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div className="rounded-2xl bg-red-900/30 border border-red-500/40 px-5 py-4 text-red-300 text-sm mb-4">
              {error}
            </div>
          )}

          {/* Table */}
          <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-white/10 text-[#9CA3AF] text-xs uppercase tracking-wide">
                    <th className="px-5 py-3 font-semibold">#</th>
                    <th className="px-5 py-3 font-semibold">Name</th>
                    <th className="px-5 py-3 font-semibold">Email</th>
                    <th className="px-5 py-3 font-semibold">Phone</th>
                    <th className="px-5 py-3 font-semibold">Subject</th>
                    <th className="px-5 py-3 font-semibold">Registered</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-[#9CA3AF]">
                        Loading…
                      </td>
                    </tr>
                  ) : regs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-[#9CA3AF]">
                        No registrations yet.
                      </td>
                    </tr>
                  ) : (
                    regs.map((r, i) => (
                      <tr
                        key={r.id}
                        className="border-b border-white/5 hover:bg-white/5 transition"
                      >
                        <td className="px-5 py-3 text-[#6B7280]">{(page - 1) * limit + i + 1}</td>
                        <td className="px-5 py-3 font-semibold text-white">{r.name}</td>
                        <td className="px-5 py-3 text-[#D1D5DB]">{r.email}</td>
                        <td className="px-5 py-3 text-[#9CA3AF]">{r.phone || "—"}</td>
                        <td className="px-5 py-3">
                          <span className={`rounded-full px-3 py-1 text-xs font-bold ${
                            r.subject === "C" ? "bg-blue-900/40 text-blue-300" :
                            r.subject === "DSA" ? "bg-violet-900/40 text-violet-300" :
                            r.subject === "Both" ? "bg-green-900/40 text-green-300" :
                            "bg-white/10 text-[#9CA3AF]"
                          }`}>
                            {subjectLabel(r.subject)}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-[#9CA3AF] whitespace-nowrap">{fmt(r.createdAt)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {!loading && totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-white/10">
                <span className="text-xs text-[#9CA3AF]">
                  Showing {(page - 1) * limit + 1}–{Math.min(page * limit, total)} of {total}
                </span>
                <div className="flex gap-2">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="rounded-lg px-3 py-1.5 text-sm bg-white/10 text-white disabled:opacity-40 hover:bg-white/15 transition"
                  >
                    ← Prev
                  </button>
                  <span className="rounded-lg px-3 py-1.5 text-sm bg-[#6D28D9] text-white font-bold">
                    {page} / {totalPages}
                  </span>
                  <button
                    disabled={page === totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-lg px-3 py-1.5 text-sm bg-white/10 text-white disabled:opacity-40 hover:bg-white/15 transition"
                  >
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>

        </div>
      </main>
    </>
  );
}
