/**
 * Chat reports: a student reports a message in the lesson chat (AskNow) or the live-class chat.
 *
 * What happens, in order:
 *  1. The message is looked up on the SERVER (sender, role, text). The app only sends the message id.
 *  2. The reporter must be allowed to see that chat, it can't be their own message, Codo's answers
 *     and system messages can't be reported.
 *  3. The report is saved with a copy of the text (so it can be reviewed even if the message changes).
 *     One report per student per message (database rule).
 *  4. Severity comes from the reason (server side). The support team is emailed once per level:
 *     critical / high reasons at the first report, anything else when THRESHOLD students reported it.
 *
 * Saving the report never fails because of the email: if the email can't be sent, the report is still
 * in the admin queue (the queue is what keeps the 24-hour review promise).
 */
import { prisma } from "@/app/lib/prisma";
import { isActiveEnrollment } from "@/app/lib/access";
import { resolveJoinAccess } from "@/app/lib/live/live-permissions";
import { resolveLessonContext, AI_SENDER_ID } from "@/app/lib/lesson-chat";
import { sendEmailChecked } from "@/app/lib/mail";
import { LEGAL } from "@/app/lib/legal";
import { logger } from "@/app/lib/logger";
import { isMinorDob } from "@/app/lib/age";
import { buildEscalationEmail } from "@/app/lib/chat-report-email";
import {
  EscalationLevel,
  REPORT_NOTE_MAX,
  ReportSeverity,
  accountTypeLabel,
  bumpForStaff,
  escalationLevels,
  isReasonCode,
  severityFor,
} from "@/app/lib/chat-report-rules";

export type ChatKind = "live" | "lesson";

export interface ReportResult {
  status: number;
  message: string;
}

interface ReportableMessage {
  senderId: string;
  senderRole: string;
  text: string;
  createdAt: Date;
  contextId: string;
  courseId: string;
  contextLine: string;
}

const NOT_FOUND: ReportResult = { status: 404, message: "That message was not found." };

/** Look the message up and check the reporter may see it. Null = not found / no access. */
async function loadReportable(kind: ChatKind, messageId: string, reporterId: string): Promise<ReportableMessage | ReportResult> {
  if (kind === "live") {
    const m = await prisma.liveChatMessage.findUnique({
      where: { id: messageId },
      select: { senderId: true, senderRole: true, message: true, messageType: true, liveClassId: true, createdAt: true },
    });
    if (!m || m.messageType === "SYSTEM") return NOT_FOUND;
    const cls = await prisma.liveClass.findUnique({
      where: { id: m.liveClassId },
      select: { courseId: true, hostUserId: true, title: true },
    });
    if (!cls) return NOT_FOUND;
    const access = await resolveJoinAccess(reporterId, { courseId: cls.courseId, hostUserId: cls.hostUserId });
    if (!access.allowed) return NOT_FOUND; // never reveal that a message exists to someone who can't see it
    const course = await prisma.course.findUnique({ where: { id: cls.courseId }, select: { title: true } });
    return {
      senderId: m.senderId,
      senderRole: m.senderRole,
      text: m.message,
      createdAt: m.createdAt,
      contextId: m.liveClassId,
      courseId: cls.courseId,
      contextLine: `Live class: ${cls.title || "Live class"}${course ? ` (${course.title})` : ""}`,
    };
  }

  const m = await prisma.lessonChatMessage.findUnique({
    where: { id: messageId },
    select: { senderId: true, senderRole: true, text: true, lessonId: true, courseId: true, createdAt: true },
  });
  if (!m) return NOT_FOUND;
  if (m.senderRole === "ai" || m.senderId === AI_SENDER_ID) {
    return { status: 400, message: "Codo's answers can't be reported here. Use the expert button if an answer is wrong." };
  }
  const ctx = await resolveLessonContext(m.lessonId);
  if (!ctx) return NOT_FOUND;
  let allowed = !!ctx.instructorUserId && ctx.instructorUserId === reporterId;
  if (!allowed) {
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: reporterId, courseId: ctx.courseId } },
      select: { id: true, expiresAt: true },
    });
    allowed = isActiveEnrollment(enrollment);
  }
  if (!allowed) return NOT_FOUND;
  return {
    senderId: m.senderId,
    senderRole: m.senderRole,
    text: m.text,
    createdAt: m.createdAt,
    contextId: m.lessonId,
    courseId: m.courseId,
    contextLine: `Lesson chat: ${ctx.lessonTitle} (${ctx.courseTitle})`,
  };
}

const isResult = (v: ReportableMessage | ReportResult): v is ReportResult => "status" in v;

export async function submitChatReport(input: {
  kind: ChatKind;
  messageId: string;
  reporterId: string;
  reasonCode?: string | null;
  note?: string | null;
}): Promise<ReportResult> {
  // Older app builds send no reason code: they count as "other".
  const reasonCode = isReasonCode(input.reasonCode) ? input.reasonCode : "other";
  if (input.reasonCode && !isReasonCode(input.reasonCode)) {
    return { status: 400, message: "Please choose a reason from the list." };
  }
  const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, REPORT_NOTE_MAX);

  const msg = await loadReportable(input.kind, input.messageId, input.reporterId);
  if (isResult(msg)) return msg;
  if (msg.senderId === input.reporterId) return { status: 400, message: "You can't report your own message." };

  const severity = bumpForStaff(severityFor(reasonCode), msg.senderRole);

  let reportId: string;
  try {
    const created = await prisma.chatReport.create({
      data: {
        reporterId: input.reporterId,
        kind: input.kind,
        messageId: input.messageId,
        reportedUserId: msg.senderId,
        reason: note,
        reasonCode,
        severity,
        snapshotText: msg.text,
        senderRole: msg.senderRole,
        contextId: msg.contextId,
        courseId: msg.courseId,
      },
      select: { id: true },
    });
    reportId = created.id;
  } catch (err) {
    // Reporting the same message twice is fine: it is already on file.
    if ((err as { code?: string })?.code === "P2002") {
      return { status: 200, message: "Thank you. We already have your report and will look at it." };
    }
    throw err;
  }

  logger.warn("chat-report", "reported", {
    kind: input.kind, messageId: input.messageId, reporterId: input.reporterId, reportedUserId: msg.senderId, severity, reasonCode, reportId,
  });

  try {
    await escalateIfNeeded(input.kind, input.messageId, msg);
  } catch (err) {
    // The report is saved; support still sees it in the admin queue.
    logger.error("chat-report", "escalation_failed", { kind: input.kind, messageId: input.messageId, error: err instanceof Error ? err.message : "Unknown" });
  }

  return { status: 201, message: "Thank you. Our team will look at this message within 24 hours." };
}

/** Decide whether the support team must be emailed now, and send ONE email for the new levels. */
async function escalateIfNeeded(kind: ChatKind, messageId: string, msg: ReportableMessage): Promise<void> {
  const reports = await prisma.chatReport.findMany({
    where: { kind, messageId },
    select: { reasonCode: true, severity: true, reason: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
  const levels = escalationLevels(reports.map((r) => r.severity as ReportSeverity));
  if (!levels.length) return;

  // One row per (message, level): the unique key makes sure two students reporting at the same
  // moment can't both send the email.
  const fresh: EscalationLevel[] = [];
  for (const level of levels) {
    try {
      await prisma.chatReportEscalation.create({ data: { kind, messageId, level, reportCount: reports.length } });
      fresh.push(level);
    } catch (err) {
      if ((err as { code?: string })?.code !== "P2002") throw err;
    }
  }
  if (!fresh.length) return;

  const owner = await prisma.user.findUnique({
    where: { id: msg.senderId },
    select: {
      id: true, name: true, email: true, role: true,
      student: { select: { studentDob: true, parentName: true, parentEmail: true, parentContact: true } },
    },
  });
  const isMinor = isMinorDob(owner?.student?.studentDob);
  const otherReportsAgainstUser = await prisma.chatReport.count({
    where: { reportedUserId: msg.senderId, NOT: { kind, messageId } },
  });

  const { subject, html } = buildEscalationEmail({
    levels: fresh,
    kind,
    messageId,
    reportCount: reports.length,
    messageText: msg.text,
    messageTime: msg.createdAt.toISOString(),
    contextLine: msg.contextLine,
    sender: {
      id: msg.senderId,
      name: owner?.name ?? "",
      email: owner?.email ?? "",
      role: msg.senderRole,
      accountType: accountTypeLabel(isMinor),
      // Contact details of the parent only when the account is (or may be) a child's.
      parent: isMinor === false
        ? null
        : { name: owner?.student?.parentName ?? "", email: owner?.student?.parentEmail ?? "", phone: owner?.student?.parentContact ?? "" },
    },
    reports: reports.map((r) => ({
      reasonCode: r.reasonCode,
      severity: r.severity as ReportSeverity,
      note: r.reason,
      createdAt: r.createdAt.toISOString(),
    })),
    otherReportsAgainstUser,
  });

  const sent = await sendEmailChecked(LEGAL.supportEmail, subject, html).catch(() => false);
  if (sent) {
    await prisma.chatReportEscalation.updateMany({
      where: { kind, messageId, level: { in: fresh } },
      data: { emailSent: true },
    });
  } else {
    logger.error("chat-report", "email_not_sent", { kind, messageId, levels: fresh });
  }
}
