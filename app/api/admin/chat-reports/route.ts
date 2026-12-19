import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireSuperAdmin } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { logger } from "@/app/lib/logger";
import { isMinorDob } from "@/app/lib/age";
import {
  ReportSeverity,
  accountTypeLabel,
  maxSeverity,
  reasonLabel,
} from "@/app/lib/chat-report-rules";
import { removedMessageIds, setChatMessageRemoved } from "@/app/lib/chat-removed";

/**
 * Super-admin: the chat reports queue.
 *   GET   ?status=open|reviewed|dismissed|all   → one case per reported message (most serious first)
 *                                                  + the chat mutes that are on right now
 *   PATCH { op: "review", kind, messageId, status: "reviewed"|"dismissed", action?, actionNote?,
 *           removeMessage?: true, mute?: { days, scope } }
 *   PATCH { op: "restore", kind, messageId }    → show a removed message again (a mistake)
 *   PATCH { op: "lift", restrictionId }         → turn a student's chat back on
 *
 * Only a super-admin can open this: it shows a child's message and the parent's contact details.
 */
const RANK: Record<ReportSeverity, number> = { normal: 0, high: 1, critical: 2 };
const STATUSES = ["open", "reviewed", "dismissed"] as const;
const ACTIONS = ["no_action", "warned", "muted", "removed", "removed_muted"] as const;
const SCOPES = ["all", "live", "lesson"] as const;
const MAX_ROWS = 500;
const MAX_CASES = 100;

export async function GET(req: NextRequest) {
  try {
    const { error } = requireSuperAdmin(req);
    if (error) return error;

    const raw = req.nextUrl.searchParams.get("status") ?? "open";
    const status = (STATUSES as readonly string[]).includes(raw) ? raw : raw === "all" ? "all" : "open";

    const rows = await prisma.chatReport.findMany({
      where: status === "all" ? {} : { status },
      orderBy: { createdAt: "desc" },
      take: MAX_ROWS,
    });

    // One case per (kind, message).
    const groups = new Map<string, typeof rows>();
    for (const r of rows) {
      const key = `${r.kind}:${r.messageId}`;
      groups.set(key, [...(groups.get(key) ?? []), r]);
    }

    const ownerIds = [...new Set(rows.map((r) => r.reportedUserId).filter((v): v is string => !!v))];
    const owners = ownerIds.length
      ? await prisma.user.findMany({
          where: { id: { in: ownerIds } },
          select: {
            id: true, name: true, email: true, role: true,
            student: { select: { studentDob: true, parentName: true, parentEmail: true, parentContact: true } },
          },
        })
      : [];
    const ownerMap = new Map(owners.map((o) => [o.id, o]));

    const cases = [...groups.entries()].map(([key, list]) => {
      const first = list[list.length - 1];
      const last = list[0];
      const sev = maxSeverity(list.map((r) => r.severity as ReportSeverity));
      const owner = first.reportedUserId ? ownerMap.get(first.reportedUserId) : undefined;
      const isMinor = isMinorDob(owner?.student?.studentDob);
      const reasonCounts = new Map<string, number>();
      for (const r of list) reasonCounts.set(reasonLabel(r.reasonCode), (reasonCounts.get(reasonLabel(r.reasonCode)) ?? 0) + 1);
      const reviewed = list.find((r) => r.reviewedAt);
      return {
        key,
        kind: first.kind,
        messageId: first.messageId,
        severity: sev,
        status: list.some((r) => r.status === "open") ? "open" : last.status,
        reportCount: list.length,
        snapshotText: list.find((r) => r.snapshotText)?.snapshotText ?? null,
        senderRole: first.senderRole,
        contextId: first.contextId,
        reasons: [...reasonCounts.entries()].map(([label, count]) => ({ label, count })),
        notes: list.map((r) => r.reason).filter((n) => n.trim()),
        firstAt: first.createdAt,
        lastAt: last.createdAt,
        action: reviewed?.action ?? null,
        actionNote: reviewed?.actionNote ?? null,
        reviewedAt: reviewed?.reviewedAt ?? null,
        owner: owner
          ? {
              id: owner.id,
              name: owner.name,
              email: owner.email,
              accountType: accountTypeLabel(isMinor),
              parent: isMinor === false ? null : {
                name: owner.student?.parentName ?? "", email: owner.student?.parentEmail ?? "", phone: owner.student?.parentContact ?? "",
              },
            }
          : null,
      };
    });
    cases.sort((a, b) => RANK[b.severity] - RANK[a.severity] || +new Date(b.lastAt) - +new Date(a.lastAt));
    const shown = cases.slice(0, MAX_CASES);
    const [removedLive, removedLesson] = await Promise.all([
      removedMessageIds("live", shown.filter((c) => c.kind === "live").map((c) => c.messageId)),
      removedMessageIds("lesson", shown.filter((c) => c.kind === "lesson").map((c) => c.messageId)),
    ]);
    // "codo" cases are AI answers (not stored chat messages), so they can never be "removed".
    const casesOut = shown.map((c) => ({
      ...c,
      removed: c.kind === "codo" ? false : (c.kind === "live" ? removedLive : removedLesson).has(c.messageId),
    }));

    const now = new Date();
    const muteRows = await prisma.chatRestriction.findMany({
      where: { liftedAt: null, until: { gt: now } },
      orderBy: { until: "desc" },
      take: 100,
    });
    const muteUsers = muteRows.length
      ? await prisma.user.findMany({ where: { id: { in: muteRows.map((m) => m.userId) } }, select: { id: true, name: true, email: true } })
      : [];
    const muteUserMap = new Map(muteUsers.map((u) => [u.id, u]));
    const mutes = muteRows.map((m) => ({
      id: m.id, userId: m.userId, scope: m.scope, until: m.until, reason: m.reason,
      name: muteUserMap.get(m.userId)?.name ?? "", email: muteUserMap.get(m.userId)?.email ?? "",
    }));

    return apiSuccess({ cases: casesOut, mutes });
  } catch (err) {
    logger.error("admin-chat-reports", "get_error", { error: err instanceof Error ? err.message : "unknown" });
    return apiError(500, "Could not load the chat reports.");
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const { error, user } = requireSuperAdmin(req);
    if (error) return error;

    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

    if (body.op === "lift") {
      const id = typeof body.restrictionId === "string" ? body.restrictionId : "";
      if (!id) return apiError(400, "restrictionId is required.");
      const r = await prisma.chatRestriction.updateMany({
        where: { id, liftedAt: null },
        data: { liftedAt: new Date(), liftedBy: user!.userId },
      });
      if (!r.count) return apiError(404, "That chat mute is not active.");
      return apiSuccess({ message: "The student's chat is turned back on." });
    }

    if (body.op === "restore") {
      const rk = body.kind === "live" || body.kind === "lesson" ? body.kind : null;
      const rid = typeof body.messageId === "string" ? body.messageId : "";
      if (!rk || !rid) return apiError(400, "kind and messageId are required.");
      if (!(await setChatMessageRemoved(rk, rid, false))) return apiError(404, "That message no longer exists.");
      logger.warn("admin-chat-reports", "restored", { kind: rk, messageId: rid, by: user!.userId });
      return apiSuccess({ message: "The message is visible in the chat again." });
    }

    if (body.op !== "review") return apiError(400, "Unknown operation.");

    const kind = body.kind === "live" || body.kind === "lesson" || body.kind === "codo" ? body.kind : null;
    const messageId = typeof body.messageId === "string" ? body.messageId : "";
    const status = (["reviewed", "dismissed"] as const).find((s) => s === body.status);
    if (!kind || !messageId || !status) return apiError(400, "kind, messageId and a status (reviewed or dismissed) are required.");
    if (kind === "codo" && (body.removeMessage === true || body.mute)) {
      return apiError(400, "A Codo (AI) answer can only be marked reviewed or dismissed.");
    }
    const actionNote = typeof body.actionNote === "string" ? body.actionNote.trim().slice(0, 500) : "";

    const reports = await prisma.chatReport.findMany({
      where: { kind, messageId },
      select: { id: true, reportedUserId: true, senderRole: true },
    });
    if (!reports.length) return apiError(404, "No reports found for this message.");

    let action: (typeof ACTIONS)[number] = (ACTIONS as readonly string[]).includes(String(body.action))
      ? (body.action as (typeof ACTIONS)[number])
      : "no_action";

    const remove = body.removeMessage === true;
    if (remove) {
      // Done first, so a message that no longer exists stops the request before a mute is created.
      if (kind === "codo" || !(await setChatMessageRemoved(kind, messageId, true))) {
        return apiError(404, "That message no longer exists (old chat messages are cleaned up). You can dismiss the report.");
      }
      action = "removed";
    }

    const mute = body.mute as { days?: unknown; scope?: unknown } | undefined;
    if (mute) {
      const days = Number(mute.days);
      const scope = (SCOPES as readonly string[]).includes(String(mute.scope)) ? String(mute.scope) : "all";
      const ownerId = reports[0].reportedUserId;
      if (!ownerId) return apiError(400, "The owner of this message is not known.");
      if (!Number.isInteger(days) || days < 1 || days > 365) return apiError(400, "Mute length must be 1 to 365 days.");
      if (reports[0].senderRole !== "student") return apiError(400, "Only a student's chat can be turned off here.");
      await prisma.chatRestriction.create({
        data: {
          userId: ownerId,
          scope,
          reason: actionNote,
          until: new Date(Date.now() + days * 24 * 60 * 60 * 1000),
          createdBy: user!.userId,
          reportId: reports[0].id,
        },
      });
      action = remove ? "removed_muted" : "muted";
    }

    await prisma.chatReport.updateMany({
      where: { kind, messageId },
      data: { status, action, actionNote, reviewedBy: user!.userId, reviewedAt: new Date() },
    });
    logger.warn("admin-chat-reports", "reviewed", { kind, messageId, status, action, by: user!.userId });
    return apiSuccess({ message: "Saved." });
  } catch (err) {
    logger.error("admin-chat-reports", "patch_error", { error: err instanceof Error ? err.message : "unknown" });
    return apiError(500, "Could not save. Please try again.");
  }
}
