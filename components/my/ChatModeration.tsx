"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { MoreVertical } from "lucide-react";
import { api } from "@/app/my/api";
import { REPORT_NOTE_MAX, REPORT_REASONS } from "@/app/lib/chat-report-rules";

/**
 * Report / hide for the two group chats on the website: the lesson chat (AskNow) and the live-class
 * chat. Same behaviour as the mobile app, same API:
 *   POST /api/chat/report   { kind, messageId, reasonCode, note? }
 *   GET/POST/DELETE /api/chat/blocks
 * Hiding a user only changes what THIS student sees. The server decides who can be reported or hidden.
 */
export type ChatKind = "live" | "lesson";

export interface MenuTarget {
  kind: ChatKind;
  messageId: string;
  senderId: string;
  senderName: string;
  /** false for teachers/instructors: they can be reported but not hidden. */
  canHide: boolean;
}

interface ChatBlock { userId: string; name: string }

export function useChatModeration() {
  const [blocks, setBlocks] = useState<ChatBlock[]>([]);
  const [reported, setReported] = useState<Set<string>>(() => new Set());

  // If the list can't be loaded nothing is hidden (the chat keeps working).
  useEffect(() => {
    let on = true;
    api("/api/chat/blocks").then((d) => { if (on) setBlocks(d.blocks || []); }).catch(() => {});
    return () => { on = false; };
  }, []);

  const blockedIds = useMemo(() => new Set(blocks.map((b) => b.userId)), [blocks]);

  const hide = useCallback(async (userId: string, name: string) => {
    await api("/api/chat/blocks", { method: "POST", json: { userId } });
    setBlocks((b) => (b.some((x) => x.userId === userId) ? b : [...b, { userId, name }]));
  }, []);

  const show = useCallback(async (userId: string) => {
    await api("/api/chat/blocks", { method: "DELETE", json: { userId } });
    setBlocks((b) => b.filter((x) => x.userId !== userId));
  }, []);

  const markReported = useCallback((messageId: string) => setReported((s) => new Set(s).add(messageId)), []);

  /** true when this message must not be drawn: its sender is hidden, or the student reported it. */
  const isHidden = useCallback(
    (m: { id: string; senderId: string }) => blockedIds.has(m.senderId) || reported.has(m.id),
    [blockedIds, reported],
  );

  return { blocks, hide, show, markReported, isHidden };
}

export function MessageMenuButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Message options" className="rounded p-0.5 text-white/40 hover:bg-white/10 hover:text-white">
      <MoreVertical size={14} />
    </button>
  );
}

const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function ChatMessageMenu({ target, onClose, onReported, onHide }: {
  target: MenuTarget | null;
  onClose: () => void;
  onReported: (messageId: string) => void;
  onHide: (userId: string, name: string) => Promise<void>;
}) {
  const [step, setStep] = useState<"menu" | "reasons">("menu");
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState("");

  // Every time a different message is opened, start from the first step.
  useEffect(() => { setStep("menu"); setReason(null); setNote(""); setBusy(false); setErr(""); setDone(""); }, [target?.messageId]);

  if (!target) return null;

  const send = async () => {
    if (!reason || busy) return;
    if (reason === "other" && !note.trim()) { setErr("Please write a few words about what is wrong with this message."); return; }
    setBusy(true); setErr("");
    try {
      const r = await api("/api/chat/report", {
        method: "POST",
        json: { kind: target.kind, messageId: target.messageId, reasonCode: reason, ...(reason === "other" ? { note: note.trim() } : {}) },
      });
      onReported(target.messageId);
      setDone(r.message || "Thank you. Our team will look at this message within 24 hours.");
    } catch (e) { setErr(errText(e, "Could not send your report. Please check your connection and try again.")); }
    finally { setBusy(false); }
  };

  const hide = async () => {
    if (!window.confirm(`Hide ${target.senderName}'s messages?\n\nYou won't see their messages in chats. They are not told, and you can show them again from "Hidden users".`)) return;
    setBusy(true); setErr("");
    try { await onHide(target.senderId, target.senderName); onClose(); }
    catch (e) { setErr(errText(e, "Could not hide this user. Please try again.")); }
    finally { setBusy(false); }
  };

  const row = "block w-full border-t border-white/10 py-3 text-left text-sm font-semibold hover:bg-white/5";
  return (
    <div className="fixed inset-0 z-100 flex items-end justify-center bg-black/60 p-4 sm:items-center" onClick={onClose}>
      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#16162a] p-5 text-white" onClick={(e) => e.stopPropagation()}>
        {done ? (
          <>
            <p className="text-sm">{done}</p>
            <button onClick={onClose} className="mt-4 w-full rounded-xl bg-violet-600 py-2.5 text-sm font-bold hover:bg-violet-500">Close</button>
          </>
        ) : step === "menu" ? (
          <>
            <p className="mb-3 text-sm font-bold">Message from {target.senderName}</p>
            <button className={row} onClick={() => setStep("reasons")}>🚩 Report this message</button>
            {target.canHide && <button className={row} onClick={hide} disabled={busy}>🙈 Hide {target.senderName}&apos;s messages</button>}
            {err && <p className="mt-2 text-xs text-amber-300">{err}</p>}
            <button onClick={onClose} className="mt-2 w-full py-2.5 text-sm font-semibold text-white/60">Cancel</button>
          </>
        ) : (
          <>
            <p className="mb-2 text-sm font-bold">Why are you reporting this?</p>
            <div className="max-h-72 overflow-y-auto">
              {REPORT_REASONS.map((r) => (
                <label key={r.code} className="flex cursor-pointer items-center gap-3 border-t border-white/10 py-2.5 text-sm">
                  <input type="radio" name="chat-report-reason" checked={reason === r.code} onChange={() => setReason(r.code)} />
                  {r.label}
                </label>
              ))}
              {reason === "other" && (
                <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={REPORT_NOTE_MAX} rows={3} placeholder="Write what is wrong with this message"
                  className="mt-2 w-full rounded-lg border border-white/10 bg-white/5 p-2.5 text-sm outline-none focus:border-violet-400" />
              )}
            </div>
            <p className="mt-2 text-xs text-white/50">Our team reviews every report within 24 hours. The other student is not told who reported.</p>
            {err && <p className="mt-2 text-xs text-amber-300">{err}</p>}
            <button onClick={send} disabled={!reason || busy} className="mt-3 w-full rounded-xl bg-violet-600 py-2.5 text-sm font-bold hover:bg-violet-500 disabled:opacity-50">
              {busy ? "Sending…" : "Send report"}
            </button>
            <button onClick={() => setStep("menu")} disabled={busy} className="mt-1 w-full py-2.5 text-sm font-semibold text-white/60">Back</button>
          </>
        )}
      </div>
    </div>
  );
}

/** "Hidden users (2)": lets the student show someone's messages again. Renders nothing when the list is empty. */
export function HiddenUsers({ blocks, onShow }: { blocks: ChatBlock[]; onShow: (userId: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  if (!blocks.length) return null;
  return (
    <div className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} className="text-[11px] font-semibold text-white/50 hover:text-white">Hidden users ({blocks.length})</button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-white/10 bg-[#16162a] p-2 text-xs shadow-xl">
          {blocks.map((b) => (
            <div key={b.userId} className="flex items-center justify-between gap-2 py-1.5">
              <span className="truncate">{b.name}</span>
              <button type="button" className="font-bold text-violet-300 hover:text-violet-200"
                onClick={() => { setErr(""); onShow(b.userId).catch((e) => setErr(errText(e, "Could not show this user."))); }}>Show</button>
            </div>
          ))}
          {err && <p className="mt-1 text-amber-300">{err}</p>}
        </div>
      )}
    </div>
  );
}

/** One-time rules card above the chat box. Closing it remembers that on this device for this student. */
export function ChatRulesNotice({ userId }: { userId?: string }) {
  const key = `ck_chat_rules_v1:${userId || "anon"}`;
  const [show, setShow] = useState(false);
  useEffect(() => { try { setShow(!localStorage.getItem(key)); } catch { setShow(false); } }, [key]);
  if (!show) return null;
  const close = () => { try { localStorage.setItem(key, "1"); } catch { /* ignore */ } setShow(false); };
  return (
    <div className="mb-2 rounded-xl border border-sky-400/25 bg-sky-400/10 p-3 text-xs text-white/80">
      <p className="mb-1 font-bold text-sky-200">Chat rules</p>
      <ul className="list-disc space-y-0.5 pl-4">
        <li>Be kind and respectful to everyone.</li>
        <li>Never share your phone number, address or social media.</li>
        <li>See a message that is not okay? Tap the ⋮ next to it and report it. Our team reviews reports within 24 hours.</li>
      </ul>
      <button onClick={close} className="mt-2 rounded-lg bg-sky-500/30 px-3 py-1 font-bold text-sky-100 hover:bg-sky-500/40">Got it</button>
    </div>
  );
}
