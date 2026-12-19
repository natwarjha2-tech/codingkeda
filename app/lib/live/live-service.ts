/**
 * CodingKida — Live Class service (ISOLATED MODULE)
 *
 * Orchestrates the live-class lifecycle: DB rows (LiveClass / LiveParticipant)
 * + the Chime control plane (chime.ts). Routes stay thin — ALL business rules,
 * access decisions and Chime calls live here, so both desktop (teacher) and
 * mobile/desktop (students) hit identical, tested logic (no duplication).
 *
 * Isolation: only touches the standalone live-* tables + chime.ts +
 * live-permissions.ts. It never writes to Course / User / Enrollment.
 *
 * Trust model (PDF §15): callers pass the authenticated userId (derived from
 * the JWT by the route). The client NEVER supplies role, meetingId, or
 * attendee identity — those are derived/loaded here from the DB and Chime.
 */

import { prisma } from "@/app/lib/prisma";
import {
  createChimeMeeting,
  createChimeAttendee,
  deleteChimeMeeting,
  getChimeMeeting,
} from "@/app/lib/live/chime";
import {
  isCourseInstructor,
  resolveJoinAccess,
} from "@/app/lib/live/live-permissions";
import {
  CHIME_MEDIA_REGION,
  LIVE_HOST_GRACE_MS,
  LIVE_SWEEP_THROTTLE_MS,
} from "@/app/lib/live/live-config";
import { randomUUID } from "crypto";
import {
  startMediaCapture,
  startMediaConcatenation,
  stopMediaCapture,
} from "@/app/lib/live/recording";
import {
  getSignedFileUrl,
  getSignedFileUrlFromUrl,
  getS3KeyFromUrl,
  getPublicUrl,
  resolveRecordingObjectKey,
} from "@/app/lib/s3";
import {
  getEnrolledCourseIds,
  getUsersEnrolledInCourse,
} from "@/app/repositories/enrollment.repository";
import {
  getCloudFrontSignedCookies,
  getHlsMasterUrl,
  isCloudFrontConfigured,
  type CloudFrontCookies,
} from "@/app/lib/s3";
import {
  deleteRecordingMedia,
  getRecordingHlsStatus,
  getRecordingTimeline,
  isRecordingHlsReady,
  queueRecordingHls,
  recordingHlsPrefix,
  type RecordingHlsStatus,
} from "@/app/lib/live/recording-hls";
import { notifyLiveClassScheduled } from "@/app/lib/notification";

/** Result wrapper so routes can map {ok,status,message} → apiSuccess/apiError. */
export interface ServiceResult<T> {
  ok: boolean;
  status: number;
  message?: string;
  data?: T;
}

function fail<T>(status: number, message: string): ServiceResult<T> {
  return { ok: false, status, message };
}
function ok<T>(data: T, status = 200): ServiceResult<T> {
  return { ok: true, status, data };
}

/** Public-safe view of a LiveClass (no internal churn exposed). */
export interface LiveClassDTO {
  id: string;
  courseId: string;
  hostUserId: string;
  title: string;
  instructorName: string;
  durationMinutes: number | null;
  agenda: string;
  status: string;
  scheduledAt: string | null;
  startedAt: string | null;
  endedAt: string | null;
  // Actual run length in minutes (M6), DERIVED from startedAt→endedAt. null
  // until the class has both a start and an end. No new DB column — computed
  // from the timestamps we already store.
  actualDurationMinutes: number | null;
  mediaRegion: string;
  recordingUrl: string | null;
  createdAt: string;
}

type LiveClassRow = {
  id: string;
  courseId: string;
  hostUserId: string;
  chimeMeetingId: string;
  mediaRegion: string;
  title: string;
  instructorName: string;
  durationMinutes: number | null;
  agenda: string;
  status: string;
  scheduledAt: Date | null;
  startedAt: Date | null;
  endedAt: Date | null;
  recordingUrl: string | null;
  createdAt: Date;
};

function toDTO(c: LiveClassRow): LiveClassDTO {
  return {
    id: c.id,
    courseId: c.courseId,
    hostUserId: c.hostUserId,
    title: c.title,
    instructorName: c.instructorName,
    durationMinutes: c.durationMinutes,
    agenda: c.agenda,
    status: c.status,
    scheduledAt: c.scheduledAt ? c.scheduledAt.toISOString() : null,
    startedAt: c.startedAt ? c.startedAt.toISOString() : null,
    endedAt: c.endedAt ? c.endedAt.toISOString() : null,
    actualDurationMinutes:
      c.startedAt && c.endedAt
        ? Math.max(0, Math.round((c.endedAt.getTime() - c.startedAt.getTime()) / 60000))
        : null,
    mediaRegion: c.mediaRegion,
    recordingUrl: c.recordingUrl,
    createdAt: c.createdAt.toISOString(),
  };
}

/**
 * Schedule / create a live class. Only the course instructor (or creator) may
 * create a class for that course. Does NOT touch Chime — the meeting is created
 * lazily on start (so no cost/resource is reserved for a class that may never
 * run).
 */
export async function createLiveClass(opts: {
  requesterId: string;
  courseId: string;
  title?: string;
  instructorName?: string;
  durationMinutes?: number | null;
  agenda?: string;
  scheduledAt?: string | null;
}): Promise<ServiceResult<LiveClassDTO>> {
  const courseId = (opts.courseId || "").trim();
  if (!courseId) return fail(400, "courseId is required.");

  // Only the instructor/owner of the course can schedule a class for it.
  if (!(await isCourseInstructor(opts.requesterId, courseId))) {
    return fail(403, "Only the course instructor can schedule a live class.");
  }

  let scheduledAt: Date | null = null;
  if (opts.scheduledAt) {
    const d = new Date(opts.scheduledAt);
    if (isNaN(d.getTime())) return fail(400, "scheduledAt is not a valid date.");
    scheduledAt = d;
  }

  // Normalize duration: a positive integer within a sane cap, else null.
  let durationMinutes: number | null = null;
  if (opts.durationMinutes != null) {
    const n = Math.round(Number(opts.durationMinutes));
    if (Number.isFinite(n) && n > 0 && n <= 24 * 60) durationMinutes = n;
  }

  const created = await prisma.liveClass.create({
    data: {
      courseId,
      hostUserId: opts.requesterId,
      title: (opts.title || "").trim(),
      instructorName: (opts.instructorName || "").trim().slice(0, 120),
      durationMinutes,
      agenda: (opts.agenda || "").trim().slice(0, 2000),
      scheduledAt,
      status: "scheduled",
    },
  });

  // Notify every enrolled student that a class was scheduled (Problem 1a).
  await _notifyClassToEnrolled(created, opts.requesterId);

  return ok(toDTO(created), 201);
}

/**
 * Shared "notify enrolled students about a scheduled class" fan-out. Used by
 * BOTH createLiveClass and updateLiveClass (reschedule re-notify) — single
 * source, no duplicated notification logic.
 *
 * Best-effort + NON-BLOCKING: a notification failure never fails the caller.
 * Idempotent per (class, student) at the notification layer so a re-schedule
 * updates/dedupes rather than spamming. The host (scheduler) is skipped.
 */
async function _notifyClassToEnrolled(
  classRow: LiveClassRow,
  requesterId: string
): Promise<void> {
  try {
    const studentIds = await getUsersEnrolledInCourse(classRow.courseId);
    const recipients = studentIds.filter((uid) => uid !== requesterId);
    if (recipients.length === 0) return;

    let courseName = "";
    try {
      const course = await prisma.course.findUnique({
        where: { id: classRow.courseId },
        select: { title: true },
      });
      courseName = course?.title || "";
    } catch {
      // Non-fatal — notification still goes out with an empty course name.
    }

    const scheduledAtIso = classRow.scheduledAt ? classRow.scheduledAt.toISOString() : null;
    await Promise.allSettled(
      recipients.map((uid) =>
        notifyLiveClassScheduled({
          userId: uid,
          classId: classRow.id,
          courseId: classRow.courseId,
          courseName,
          classTitle: classRow.title,
          instructorName: classRow.instructorName,
          scheduledAt: scheduledAtIso,
        })
      )
    );
  } catch (err) {
    console.error("Live class scheduled-notification fan-out failed (non-fatal):", err);
  }
}

/**
 * Edit a SCHEDULED live class (instructor action). Only not-yet-started classes
 * are editable (a live/ended/cancelled class can't be rescheduled). Applies the
 * same validation/normalization as create. On success, re-notifies enrolled
 * students (reschedule communication) via the shared fan-out.
 */
export async function updateLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
  title?: string;
  instructorName?: string;
  durationMinutes?: number | null;
  agenda?: string;
  scheduledAt?: string | null;
}): Promise<ServiceResult<LiveClassDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can edit this class.");
  }

  // Only a still-scheduled class can be edited. (Mirror cancel's guards.)
  if (liveClass.status === "live") return fail(409, "A live class is running — end it instead of editing.");
  if (liveClass.status === "ended") return fail(409, "This class has already ended.");
  if (liveClass.status === "cancelled") return fail(409, "This class was cancelled.");

  // Build a patch only from fields that were actually provided, with the same
  // normalization create uses.
  const data: {
    title?: string;
    instructorName?: string;
    agenda?: string;
    durationMinutes?: number | null;
    scheduledAt?: Date | null;
  } = {};

  if (opts.title !== undefined) data.title = (opts.title || "").trim();
  if (opts.instructorName !== undefined) data.instructorName = (opts.instructorName || "").trim().slice(0, 120);
  if (opts.agenda !== undefined) data.agenda = (opts.agenda || "").trim().slice(0, 2000);

  if (opts.durationMinutes !== undefined) {
    let durationMinutes: number | null = null;
    if (opts.durationMinutes != null) {
      const n = Math.round(Number(opts.durationMinutes));
      if (Number.isFinite(n) && n > 0 && n <= 24 * 60) durationMinutes = n;
    }
    data.durationMinutes = durationMinutes;
  }

  if (opts.scheduledAt !== undefined) {
    if (opts.scheduledAt) {
      const d = new Date(opts.scheduledAt);
      if (isNaN(d.getTime())) return fail(400, "scheduledAt is not a valid date.");
      data.scheduledAt = d;
    } else {
      data.scheduledAt = null;
    }
  }

  const updated = await prisma.liveClass.update({
    where: { id: liveClass.id },
    data,
  });

  // Reschedule communication: re-notify enrolled students so they see the
  // updated details (shared fan-out — no duplicated notify logic).
  await _notifyClassToEnrolled(updated, opts.requesterId);

  return ok(toDTO(updated));
}

/**
 * List a course's live classes (newest first). Instructor/owner only — this is
 * the admin management view. Isolated read; no Chime calls.
 */
export async function listLiveClasses(opts: {
  requesterId: string;
  courseId: string;
}): Promise<ServiceResult<{ classes: LiveClassDTO[] }>> {
  const courseId = (opts.courseId || "").trim();
  if (!courseId) return fail(400, "courseId is required.");

  if (!(await isCourseInstructor(opts.requesterId, courseId))) {
    return fail(403, "Only the course instructor can view its live classes.");
  }

  const rows = await prisma.liveClass.findMany({
    where: { courseId },
    orderBy: { createdAt: "desc" },
  });

  return ok({ classes: rows.map(toDTO) });
}

/**
 * List the live classes a STUDENT can see — scheduled + live classes across the
 * courses they're enrolled in (newest-relevant first). Ended/cancelled are
 * omitted (students join upcoming/live; recordings are a separate flow). Course
 * titles are resolved in one read-only batch (no FK, keeps the feature isolated).
 */
export async function listStudentClasses(opts: {
  requesterId: string;
}): Promise<ServiceResult<{ classes: (LiveClassDTO & { courseTitle: string })[] }>> {
  // Opportunistic host-disconnect sweep (Phase 3): auto-end any ghost "live"
  // classes before listing, so a student never sees/joins a class whose host
  // vanished. Throttled + idempotent; awaited so the list reflects the result,
  // but it is cheap (indexed query, usually finds nothing).
  await autoEndStaleClasses();

  const courseIds = await getEnrolledCourseIds(opts.requesterId);
  if (courseIds.length === 0) return ok({ classes: [] });

  const rows = await prisma.liveClass.findMany({
    where: { courseId: { in: courseIds }, status: { in: ["scheduled", "live"] } },
    orderBy: [{ status: "asc" }, { scheduledAt: "asc" }],
  });
  if (rows.length === 0) return ok({ classes: [] });

  // Resolve course titles once (read-only; no relation = isolation preserved).
  const uniqueCourseIds = [...new Set(rows.map((r) => r.courseId))];
  const courses = await prisma.course.findMany({
    where: { id: { in: uniqueCourseIds } },
    select: { id: true, title: true },
  });
  const titleMap = new Map(courses.map((c) => [c.id, c.title]));

  const classes = rows.map((r) => ({
    ...toDTO(r),
    courseTitle: titleMap.get(r.courseId) || "",
  }));
  return ok({ classes });
}

/**
 * List the live classes a TEACHER hosts — scheduled + live classes where they
 * are the host (the account that scheduled them from the admin panel). Used by
 * the desktop teacher view to Start Now / Rejoin / End. Course titles resolved
 * in one read-only batch (no FK → isolation preserved). Mirrors
 * listStudentClasses so both views share the same shape.
 */
export async function listHostingClasses(opts: {
  requesterId: string;
}): Promise<ServiceResult<{ classes: (LiveClassDTO & { courseTitle: string })[] }>> {
  // Same opportunistic sweep as the student list (Phase 3).
  await autoEndStaleClasses();

  const rows = await prisma.liveClass.findMany({
    where: { hostUserId: opts.requesterId, status: { in: ["scheduled", "live"] } },
    orderBy: [{ status: "asc" }, { scheduledAt: "asc" }],
  });
  if (rows.length === 0) return ok({ classes: [] });

  const uniqueCourseIds = [...new Set(rows.map((r) => r.courseId))];
  const courses = await prisma.course.findMany({
    where: { id: { in: uniqueCourseIds } },
    select: { id: true, title: true },
  });
  const titleMap = new Map(courses.map((c) => [c.id, c.title]));

  const classes = rows.map((r) => ({
    ...toDTO(r),
    courseTitle: titleMap.get(r.courseId) || "",
  }));
  return ok({ classes });
}

/**
 * Cancel a scheduled class (instructor action). Only a not-yet-ended class can
 * be cancelled. Idempotent: cancelling an already-cancelled class is a no-op
 * success. A live class should be ended (not cancelled) — guarded below.
 */
export async function cancelLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<LiveClassDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can cancel this class.");
  }

  if (liveClass.status === "cancelled") return ok(toDTO(liveClass));
  if (liveClass.status === "live") {
    return fail(409, "A live class is running — end it instead of cancelling.");
  }
  if (liveClass.status === "ended") {
    return fail(409, "This class has already ended.");
  }

  const updated = await prisma.liveClass.update({
    where: { id: liveClass.id },
    data: { status: "cancelled" },
  });
  return ok(toDTO(updated));
}

/**
 * Permanently delete a class that never ran: status "scheduled" or "cancelled" only.
 * A live or ended class can't be deleted here (an ended class keeps its recordings,
 * attendance and chat for students). Same permission as cancel: host or course instructor.
 * Any stray rows tied to the class (participants, chat, reactions) are removed with it.
 */
export async function deleteLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ id: string }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can delete this class.");
  }
  if (liveClass.status !== "scheduled" && liveClass.status !== "cancelled") {
    return fail(409, "Only a scheduled or cancelled class can be deleted. Ended classes are kept for their recordings and attendance.");
  }
  const recordings = await prisma.liveRecording.count({ where: { liveClassId: liveClass.id } });
  if (recordings > 0) return fail(409, "This class has recordings, so it can't be deleted.");

  const msgIds = (
    await prisma.liveChatMessage.findMany({ where: { liveClassId: liveClass.id }, select: { id: true } })
  ).map((m) => m.id);
  await prisma.$transaction([
    prisma.liveChatReaction.deleteMany({ where: { messageId: { in: msgIds } } }),
    prisma.liveChatMessage.deleteMany({ where: { liveClassId: liveClass.id } }),
    prisma.liveParticipant.deleteMany({ where: { liveClassId: liveClass.id } }),
    prisma.liveClass.delete({ where: { id: liveClass.id } }),
  ]);
  return ok({ id: liveClass.id });
}

/**
 * Fetch a class by id. Access: host, course instructor, or enrolled student.
 */
export async function getLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<LiveClassDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to this class.");

  return ok(toDTO(liveClass));
}

/**
 * Start a class (teacher action). Creates the Chime meeting (idempotent on the
 * LiveClass id) and flips status → "live". Only the host/instructor may start.
 * Returns the Chime Meeting object the client SDK needs to connect.
 */
export async function startLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<
  ServiceResult<{ liveClass: LiveClassDTO; meeting: unknown }>
> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  // Only the host, or the course instructor/owner, can start.
  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can start this class.");
  }

  if (liveClass.status === "ended" || liveClass.status === "cancelled") {
    return fail(409, "This class has already ended.");
  }

  // Create (or reuse, via idempotent ClientRequestToken) the Chime meeting.
  const meeting = await createChimeMeeting(liveClass.id);

  const updated = await prisma.liveClass.update({
    where: { id: liveClass.id },
    data: {
      chimeMeetingId: meeting.MeetingId!,
      mediaRegion: meeting.MediaRegion || CHIME_MEDIA_REGION,
      status: "live",
      startedAt: liveClass.startedAt ?? new Date(),
    },
  });

  return ok({ liveClass: toDTO(updated), meeting });
}

/**
 * Join a class. Access: host, instructor, or enrolled student. Returns the
 * Chime Meeting + the caller's Attendee (JoinToken) so the client SDK can
 * connect. Attendance is recorded/updated in LiveParticipant.
 *
 * The meetingId is loaded from the DB (never trusted from the client), and the
 * attendee ExternalUserId is the authenticated user's id.
 */
export async function joinLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
  clientType?: string;
}): Promise<
  ServiceResult<{ liveClass: LiveClassDTO; meeting: unknown; attendee: unknown }>
> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  if (liveClass.status !== "live") {
    return fail(409, "This class is not live yet.");
  }
  if (!liveClass.chimeMeetingId) {
    return fail(409, "This class has no active meeting.");
  }

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to this class.");

  // Host force-remove (Phase 4): a removed user cannot rejoin until the host
  // approves. The host themselves is never blocked. We return 403 so the client
  // can show an "ask to rejoin" flow. The host is identified by role=teacher.
  if (access.role !== "teacher") {
    const me = await prisma.liveParticipant.findUnique({
      where: { liveClassId_userId: { liveClassId: liveClass.id, userId: opts.requesterId } },
      select: { removed: true },
    });
    if (me?.removed) {
      return fail(403, "The host removed you from this class. You can request to rejoin.");
    }
  }

  // Load the full Chime meeting (incl. MediaPlacement) the client SDK needs to
  // connect. If Chime no longer has it, the meeting effectively ended.
  const meeting = await getChimeMeeting(liveClass.chimeMeetingId);
  if (!meeting) {
    return fail(409, "This class's meeting is no longer active.");
  }

  // Create a Chime attendee for this user (server derives identity).
  const attendee = await createChimeAttendee(
    liveClass.chimeMeetingId,
    opts.requesterId
  );

  // Record / refresh attendance. Unique on (liveClassId, userId): a rejoin
  // updates the same row (new attendee id, clear leftAt) instead of duplicating.
  const clientType = normalizeClientType(opts.clientType);
  await prisma.liveParticipant.upsert({
    where: {
      liveClassId_userId: { liveClassId: liveClass.id, userId: opts.requesterId },
    },
    create: {
      liveClassId: liveClass.id,
      userId: opts.requesterId,
      role: access.role,
      clientType,
      chimeAttendeeId: attendee.AttendeeId || "",
    },
    update: {
      role: access.role,
      clientType,
      chimeAttendeeId: attendee.AttendeeId || "",
      leftAt: null,
      joinedAt: new Date(),
    },
  });

  return ok({ liveClass: toDTO(liveClass), meeting, attendee });
}

/**
 * Mark the caller as having left the class (attendance). Best-effort: a user
 * who never joined simply has nothing to update.
 */
export async function leaveLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ left: boolean }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const participant = await prisma.liveParticipant.findUnique({
    where: {
      liveClassId_userId: { liveClassId: opts.liveClassId, userId: opts.requesterId },
    },
    select: { id: true, leftAt: true },
  });
  if (!participant) return ok({ left: false });

  if (!participant.leftAt) {
    await prisma.liveParticipant.update({
      where: { id: participant.id },
      data: { leftAt: new Date() },
    });
  }
  return ok({ left: true });
}

/** Public-safe view of one live-class participant (roster entry). */
export interface LiveParticipantDTO {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string; // teacher | student
  joinedAt: string;
  // Host-moderation state (Phase 7) so the host UI can reflect current toggles.
  audioBlocked: boolean;
  videoBlocked: boolean;
  chatBlocked: boolean;
}

/**
 * List the CURRENT participants of a live class (those who have joined and not
 * left) — the roster that powers the Zoom-style participants panel. Access:
 * host, course instructor, or enrolled student (same as join access).
 *
 * Identity (name + avatar) is resolved server-side from the User table in one
 * batch read — the client never sends it. Avatars are returned as short-lived
 * signed URLs (best-effort; a failure just yields null so the UI falls back to
 * an initial). Isolation preserved: only reads User (no writes, no new FK).
 */
export async function listLiveParticipants(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ participants: LiveParticipantDTO[] }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to this class.");

  // Currently-present participants = joined and not yet left.
  const rows = await prisma.liveParticipant.findMany({
    where: { liveClassId: liveClass.id, leftAt: null },
    select: {
      userId: true,
      role: true,
      joinedAt: true,
      audioBlocked: true,
      videoBlocked: true,
      chatBlocked: true,
    },
    orderBy: { joinedAt: "asc" },
  });
  if (rows.length === 0) return ok({ participants: [] });

  // Batch-resolve names + avatars (one read, no per-row round-trips).
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, avatarUrl: true },
  });
  const userMap = new Map(users.map((u) => [u.id, u]));

  // Sign avatars best-effort (never fail the whole roster for one bad URL).
  const participants: LiveParticipantDTO[] = await Promise.all(
    rows.map(async (r) => {
      const u = userMap.get(r.userId);
      let avatarUrl: string | null = null;
      if (u?.avatarUrl) {
        try {
          avatarUrl = getS3KeyFromUrl(u.avatarUrl)
            ? await getSignedFileUrlFromUrl(u.avatarUrl, 86400)
            : u.avatarUrl;
        } catch {
          avatarUrl = null;
        }
      }
      return {
        userId: r.userId,
        name: u?.name || "Participant",
        avatarUrl,
        role: r.role,
        joinedAt: r.joinedAt.toISOString(),
        audioBlocked: r.audioBlocked,
        videoBlocked: r.videoBlocked,
        chatBlocked: r.chatBlocked,
      };
    })
  );

  return ok({ participants });
}

/**
 * Host BULK moderation (Phase 7): enable/disable audio, video, or chat for ALL
 * participants of a class in one operation. Host/instructor only. Scales to any
 * class size — a single `updateMany` (plus the client sends one broadcast). The
 * host themselves is excluded so a host never blocks their own A/V/chat.
 */
export async function moderateAllParticipants(opts: {
  requesterId: string;
  liveClassId: string;
  type: "audio" | "video" | "chat";
  blocked: boolean;
}): Promise<ServiceResult<{ type: string; blocked: boolean; count: number }>> {
  if (!["audio", "video", "chat"].includes(opts.type)) {
    return fail(400, "Invalid moderation type.");
  }

  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the host can moderate participants.");
  }

  const data =
    opts.type === "audio"
      ? { audioBlocked: opts.blocked }
      : opts.type === "video"
      ? { videoBlocked: opts.blocked }
      : { chatBlocked: opts.blocked };

  // Apply to everyone in this class EXCEPT the requester (the host).
  const result = await prisma.liveParticipant.updateMany({
    where: { liveClassId: liveClass.id, userId: { not: opts.requesterId } },
    data,
  });

  return ok({ type: opts.type, blocked: opts.blocked, count: result.count });
}

/** Shared host-authorization + class load for per-participant host actions. */
async function _loadClassForHost(
  requesterId: string,
  liveClassId: string
): Promise<
  | { ok: true; liveClass: { id: string; courseId: string; hostUserId: string } }
  | { ok: false; status: number; message: string }
> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return { ok: false, status: 404, message: "Live class not found." };
  const isHost = liveClass.hostUserId === requesterId;
  if (!isHost && !(await isCourseInstructor(requesterId, liveClass.courseId))) {
    return { ok: false, status: 403, message: "Only the host can do this." };
  }
  return { ok: true, liveClass };
}

/**
 * Host PER-PARTICIPANT moderation (Phase 4): enable/disable one participant's
 * audio, video, or chat. Host/instructor only. Complements the bulk variant.
 */
export async function moderateParticipant(opts: {
  requesterId: string;
  liveClassId: string;
  targetUserId: string;
  type: "audio" | "video" | "chat";
  blocked: boolean;
}): Promise<ServiceResult<{ targetUserId: string; type: string; blocked: boolean }>> {
  const targetUserId = (opts.targetUserId || "").trim();
  if (!targetUserId) return fail(400, "targetUserId is required.");
  if (!["audio", "video", "chat"].includes(opts.type)) return fail(400, "Invalid moderation type.");

  const access = await _loadClassForHost(opts.requesterId, opts.liveClassId);
  if (!access.ok) return fail(access.status, access.message);
  if (targetUserId === opts.requesterId) return fail(400, "You can't moderate yourself.");

  const participant = await prisma.liveParticipant.findUnique({
    where: { liveClassId_userId: { liveClassId: access.liveClass.id, userId: targetUserId } },
    select: { id: true },
  });
  if (!participant) return fail(404, "That participant is not in this class.");

  const data =
    opts.type === "audio" ? { audioBlocked: opts.blocked }
    : opts.type === "video" ? { videoBlocked: opts.blocked }
    : { chatBlocked: opts.blocked };
  await prisma.liveParticipant.update({ where: { id: participant.id }, data });

  return ok({ targetUserId, type: opts.type, blocked: opts.blocked });
}

/**
 * Host FORCE-REMOVE (Phase 4): remove a participant from the class. Marks the
 * row `removed` so a later join needs host approval. The host client also
 * broadcasts a real-time signal so the target's room closes immediately.
 */
export async function removeParticipant(opts: {
  requesterId: string;
  liveClassId: string;
  targetUserId: string;
}): Promise<ServiceResult<{ targetUserId: string }>> {
  const targetUserId = (opts.targetUserId || "").trim();
  if (!targetUserId) return fail(400, "targetUserId is required.");

  const access = await _loadClassForHost(opts.requesterId, opts.liveClassId);
  if (!access.ok) return fail(access.status, access.message);
  if (targetUserId === opts.requesterId) return fail(400, "You can't remove yourself.");

  const participant = await prisma.liveParticipant.findUnique({
    where: { liveClassId_userId: { liveClassId: access.liveClass.id, userId: targetUserId } },
    select: { id: true },
  });
  if (!participant) return fail(404, "That participant is not in this class.");

  await prisma.liveParticipant.update({
    where: { id: participant.id },
    data: { removed: true, rejoinRequestedAt: null, leftAt: new Date() },
  });
  return ok({ targetUserId });
}

/**
 * A removed user asks to REJOIN (Phase 4). Records the request so the host sees
 * it in the roster and can accept/reject. If the user wasn't actually removed,
 * this is a no-op success (they can just join normally).
 */
export async function requestRejoin(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ pending: boolean }>> {
  const participant = await prisma.liveParticipant.findUnique({
    where: { liveClassId_userId: { liveClassId: opts.liveClassId, userId: opts.requesterId } },
    select: { id: true, removed: true },
  });
  if (!participant || !participant.removed) return ok({ pending: false });

  await prisma.liveParticipant.update({
    where: { id: participant.id },
    data: { rejoinRequestedAt: new Date() },
  });
  return ok({ pending: true });
}

/**
 * Host responds to a rejoin request (Phase 4). accept → clears `removed` so the
 * user can join again; reject → keeps them removed but clears the pending flag.
 */
export async function respondRejoin(opts: {
  requesterId: string;
  liveClassId: string;
  targetUserId: string;
  accept: boolean;
}): Promise<ServiceResult<{ targetUserId: string; accepted: boolean }>> {
  const targetUserId = (opts.targetUserId || "").trim();
  if (!targetUserId) return fail(400, "targetUserId is required.");

  const access = await _loadClassForHost(opts.requesterId, opts.liveClassId);
  if (!access.ok) return fail(access.status, access.message);

  const participant = await prisma.liveParticipant.findUnique({
    where: { liveClassId_userId: { liveClassId: access.liveClass.id, userId: targetUserId } },
    select: { id: true },
  });
  if (!participant) return fail(404, "That participant is not in this class.");

  await prisma.liveParticipant.update({
    where: { id: participant.id },
    data: opts.accept
      ? { removed: false, rejoinRequestedAt: null }
      : { rejoinRequestedAt: null },
  });
  return ok({ targetUserId, accepted: opts.accept });
}

/**
 * Pending rejoin requests for a class (host polls this). Returns users who were
 * removed and have an outstanding rejoin request, with names for the prompt.
 */
export async function listRejoinRequests(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ requests: { userId: string; name: string; requestedAt: string }[] }>> {
  const access = await _loadClassForHost(opts.requesterId, opts.liveClassId);
  if (!access.ok) return fail(access.status, access.message);

  const rows = await prisma.liveParticipant.findMany({
    where: { liveClassId: access.liveClass.id, removed: true, rejoinRequestedAt: { not: null } },
    select: { userId: true, rejoinRequestedAt: true },
    orderBy: { rejoinRequestedAt: "asc" },
  });
  if (rows.length === 0) return ok({ requests: [] });

  const userIds = [...new Set(rows.map((r) => r.userId))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true },
  });
  const nameMap = new Map(users.map((u) => [u.id, u.name || "Participant"]));

  return ok({
    requests: rows.map((r) => ({
      userId: r.userId,
      name: nameMap.get(r.userId) || "Participant",
      requestedAt: r.rejoinRequestedAt!.toISOString(),
    })),
  });
}

/**
 * End a class (teacher action). Deletes the Chime meeting and flips status →
 * "ended". Only the host/instructor may end. Idempotent: ending an already
 * ended class is a no-op success.
 */
export async function endLiveClass(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<LiveClassDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can end this class.");
  }

  if (liveClass.status === "ended") {
    return ok(toDTO(liveClass));
  }

  const updated = await _endClassRow({
    id: liveClass.id,
    chimeMeetingId: liveClass.chimeMeetingId,
  });
  return ok(toDTO(updated));
}

/**
 * Shared end-core (single source of truth for ending a class). Deletes the
 * Chime meeting, flips status → "ended", stamps endedAt, and closes out any
 * still-present participants. Used by BOTH the host-triggered endLiveClass and
 * the auto-end stale-sweep (Phase 3) — so the "end a class" logic exists in
 * exactly ONE place (no duplication). Access/authorization is the CALLER's
 * responsibility (endLiveClass checks host; the sweep ends only verified-stale
 * rows).
 */
async function _endClassRow(row: { id: string; chimeMeetingId: string }): Promise<LiveClassRow> {
  // Finalize any ACTIVE recording first (M8): stop the pipeline + mark it ready
  // + stamp its duration, so ending a class (via host End, the auto-end sweep,
  // or a host-leave) never leaves an orphaned pipeline or a "forever processing"
  // recording. Best-effort — never blocks ending the class.
  try { await _finalizeRecording(row.id, "ready"); } catch (e) {
    console.error("_endClassRow: finalize recording failed", row.id, e);
  }

  // Tear down the Chime meeting (idempotent inside deleteChimeMeeting).
  if (row.chimeMeetingId) {
    await deleteChimeMeeting(row.chimeMeetingId);
  }

  const now = new Date();
  const updated = await prisma.liveClass.update({
    where: { id: row.id },
    data: { status: "ended", endedAt: now },
  });

  // Close out any participants still marked as present (attendance accuracy).
  await prisma.liveParticipant.updateMany({
    where: { liveClassId: row.id, leftAt: null },
    data: { leftAt: now },
  });

  return updated;
}

/** Participant (attendance) view for the host dashboard. */
export interface ParticipantDTO {
  userId: string;
  name: string;
  email: string;
  role: string;
  clientType: string;
  joinedAt: string;
  leftAt: string | null;
  present: boolean;
}

/**
 * List participants of a class (attendance). Access: host/instructor only —
 * attendance is teacher-facing data.
 */
export async function listParticipants(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ participants: ParticipantDTO[] }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can view attendance.");
  }

  const rows = await prisma.liveParticipant.findMany({
    where: { liveClassId: liveClass.id },
    orderBy: { joinedAt: "asc" },
    select: {
      userId: true,
      role: true,
      clientType: true,
      joinedAt: true,
      leftAt: true,
    },
  });

  // Batch-resolve name + email for the attendance record (one read, no N+1).
  // Host-only data (access checked above) — gives the instructor a proper
  // "who attended" record (M10 / P10). Email is PII, so this path is gated to
  // host/instructor only (never exposed to students).
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const users = userIds.length
    ? await prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const userMap = new Map(users.map((u) => [u.id, u]));

  const participants: ParticipantDTO[] = rows.map((p) => {
    const u = userMap.get(p.userId);
    return {
      userId: p.userId,
      name: u?.name || "Participant",
      email: u?.email || "",
      role: p.role,
      clientType: p.clientType,
      joinedAt: p.joinedAt.toISOString(),
      leftAt: p.leftAt ? p.leftAt.toISOString() : null,
      present: !p.leftAt,
    };
  });

  return ok({ participants });
}

/** Allow only the known client-type values; default to "" otherwise. */
function normalizeClientType(v?: string): string {
  const allowed = ["TEACHER_DESKTOP", "STUDENT_DESKTOP", "STUDENT_MOBILE"];
  const t = (v || "").trim().toUpperCase();
  return allowed.includes(t) ? t : "";
}

// ───────────────── Host-disconnect policy (Phase 3) ─────────────────
// A live class whose HOST has vanished (crash/close without pressing End) must
// not linger as a ghost "live" class with a leaked Chime meeting. The host's
// client sends a periodic heartbeat; a lazy stale-sweep auto-ends any live
// class whose host hasn't pinged within the grace window. No new cron infra —
// the sweep runs opportunistically (throttled) on list/join reads, and can also
// be triggered by an optional secret-protected endpoint.

/**
 * Record a host heartbeat: stamp hostLastSeenAt = now for a LIVE class the
 * caller actually hosts. Best-effort + cheap (one indexed update). Only the
 * host updates this — students' presence is already tracked via Chime. Silently
 * no-ops if the caller isn't the host or the class isn't live, so a tampered
 * client can never keep a foreign class alive.
 */
export async function recordHostHeartbeat(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ ok: boolean }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, hostUserId: true, courseId: true, status: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");
  if (liveClass.status !== "live") return ok({ ok: false });

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    // Not the host — ignore (never trust the client to keep a class alive).
    return ok({ ok: false });
  }

  await prisma.liveClass.update({
    where: { id: liveClass.id },
    data: { hostLastSeenAt: new Date() },
  });
  return ok({ ok: true });
}

// Throttle so the lazy on-read sweep never hammers the DB. Module-level in the
// long-running (EC2/PM2) Node process; a stale value just means an extra sweep,
// which is harmless (the sweep is idempotent).
let _lastSweepAt = 0;

/**
 * Auto-end stale LIVE classes whose host has gone silent past the grace window.
 * "Stale" = status 'live' AND (hostLastSeenAt older than grace, OR never pinged
 * yet but the class started longer ago than the grace window). Each stale class
 * is ended via the shared _endClassRow (Chime deleted + status/endedAt +
 * attendance closed) — students then receive Chime's MeetingEnded, which the
 * desktop surfaces as the Phase 2 "Class ended" overlay.
 *
 * Idempotent + resilient: one failing class never blocks the others.
 *
 * @param force skip the throttle (used by the explicit sweep endpoint).
 * @returns how many classes were auto-ended.
 */
export async function autoEndStaleClasses(opts?: { force?: boolean }): Promise<number> {
  const nowMs = Date.now();
  if (!opts?.force && nowMs - _lastSweepAt < LIVE_SWEEP_THROTTLE_MS) return 0;
  _lastSweepAt = nowMs;

  const cutoff = new Date(nowMs - LIVE_HOST_GRACE_MS);

  // Stale if the last host ping is older than the cutoff, OR there is no ping
  // yet and the class started before the cutoff (covers pre-heartbeat rows and
  // a host that never pinged). Classes with neither startedAt nor a ping that
  // are somehow 'live' are left alone (handled by the host via End).
  const stale = await prisma.liveClass.findMany({
    where: {
      status: "live",
      OR: [
        { hostLastSeenAt: { lt: cutoff } },
        { hostLastSeenAt: null, startedAt: { lt: cutoff } },
      ],
    },
    select: { id: true, chimeMeetingId: true },
  });

  let ended = 0;
  for (const row of stale) {
    try {
      await _endClassRow(row); // also finalizes any active recording (Phase 8)
      ended += 1;
    } catch (err) {
      console.error("autoEndStaleClasses: failed to end", row.id, err);
    }
  }

  // Stuck-recording guard (Phase 8 / J8): finalize any recording left in
  // "processing" whose class is already ended/cancelled (an edge where the
  // end-path couldn't finalize it). Keeps recording status accurate and avoids
  // "forever processing" rows + orphaned pipelines. Runs every sweep, cheaply.
  try {
    // LiveRecording has no relation to LiveClass, so resolve ended classes
    // explicitly (isolation preserved — plain id lookups).
    const processing = await prisma.liveRecording.findMany({
      where: { status: "processing" },
      select: { id: true, liveClassId: true },
    });
    if (processing.length > 0) {
      const classIds = [...new Set(processing.map((p) => p.liveClassId))];
      const endedClasses = await prisma.liveClass.findMany({
        where: { id: { in: classIds }, status: { in: ["ended", "cancelled"] } },
        select: { id: true },
      });
      const endedSet = new Set(endedClasses.map((c) => c.id));
      for (const rec of processing) {
        if (endedSet.has(rec.liveClassId)) {
          try { await _finalizeRecording(rec.liveClassId, "ready"); } catch (e) {
            console.error("autoEndStaleClasses: finalize stuck recording failed", rec.liveClassId, e);
          }
        }
      }
    }
  } catch (err) {
    console.error("autoEndStaleClasses: stuck-recording guard failed", err);
  }

  return ended;
}

// ───────────────────────── Recording (Phase 10) ─────────────────────────
// Server-side Chime Media Capture Pipeline → S3. Host-triggered only. The
// pipeline id is persisted on LiveRecording so stop is reliable. All methods
// are instructor-gated for start/stop; listing is open to class participants.

/** Public-safe view of a recording (S3 details stay internal; URL is signed). */
export interface RecordingDTO {
  id: string;
  liveClassId: string;
  status: string;
  duration: number | null;
  createdAt: string;
  url: string | null; // signed full-length MP4 (only when AWS concatenation produced one), else null
  // HLS streaming state (play via GET .../recordings/<id>/hls-auth when "ready").
  hlsStatus: RecordingHlsStatus;
}

/**
 * Start recording a live class (host action). Starts a Chime media capture
 * pipeline writing to S3 and records a LiveRecording row (status "processing").
 * Idempotent: if an active recording already exists for this class, it is
 * returned instead of starting a second pipeline.
 */
export async function startRecording(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<RecordingDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can record this class.");
  }

  if (liveClass.status !== "live" || !liveClass.chimeMeetingId) {
    return fail(409, "The class must be live to start recording.");
  }

  // Idempotency: reuse an already-active recording for this class.
  const active = await prisma.liveRecording.findFirst({
    where: { liveClassId: liveClass.id, status: "processing" },
    orderBy: { createdAt: "desc" },
  });
  if (active) {
    return ok(toRecordingDTO(active, null));
  }

  // Start the capture pipeline. The pipeline + meeting SourceArn use the
  // meeting's ACTUAL media region (stored on the row) so AWS can find the
  // meeting. If AWS rejects it (region/IAM/bucket/quota), record a `failed` row
  // (J7/J9) and surface the REAL AWS reason so misconfig is diagnosable (no more
  // guessing) instead of a generic 500.
  // One id per recording: it is the AWS idempotency token AND the S3 folder name
  // AND the DB row id, so a class can be recorded any number of times (record →
  // stop → record again) without token clashes or files mixing.
  const recordingId = randomUUID();
  let capture;
  try {
    capture = await startMediaCapture({
      chimeMeetingId: liveClass.chimeMeetingId,
      liveClassId: liveClass.id,
      recordingId,
    });
  } catch (err) {
    const awsName = (err as { name?: string })?.name || "";
    const awsMsg = (err as { message?: string })?.message || "";
    console.error("startRecording: pipeline creation failed", {
      classId: liveClass.id,
      mediaRegion: liveClass.mediaRegion,
      awsName,
      awsMsg,
    });
    try {
      await prisma.liveRecording.create({
        data: {
          liveClassId: liveClass.id,
          pipelineId: "",
          s3Bucket: "",
          s3Key: "",
          status: "failed",
        },
      });
    } catch {
      // Non-fatal: even if we can't persist the failed row, still return a clear
      // error to the caller.
    }
    // Surface a concise real reason (AWS error name) so the host/mentor can see
    // WHY it failed (e.g. a region/permission/bucket problem), not a vague
    // "please try again".
    const reason = awsName ? ` (${awsName})` : "";
    return fail(502, `Could not start recording${reason}. Please check the recording setup and try again.`);
  }

  const created = await prisma.liveRecording.create({
    data: {
      id: recordingId,
      liveClassId: liveClass.id,
      pipelineId: capture.pipelineId,
      s3Bucket: capture.s3Bucket,
      s3Key: capture.s3Key,
      status: "processing",
    },
  });

  return ok(toRecordingDTO(created, null), 201);
}

/**
 * Shared recording-finalize core (single source of truth for ending a
 * recording). Stops the active pipeline (idempotent), stamps the status
 * (`ready` | `failed`), computes + stores the actual recording duration
 * (createdAt → now), and — on success — points the class at the recording key.
 *
 * Used by BOTH the host-triggered stopRecording AND the class-end path
 * (_endClassRow) so a recording is finalized exactly once, the same way, no
 * matter how the class ends (manual stop, host End, auto-end sweep, host-leave)
 * — no duplicated stop logic, no orphaned pipelines, no "forever processing"
 * (M8/J8). Best-effort + resilient: a stop/sign failure never throws out of the
 * end flow.
 *
 * @returns the finalized recording row (or null if there was nothing active).
 */
async function _finalizeRecording(
  liveClassId: string,
  outcome: "ready" | "failed"
): Promise<LiveRecordingRow | null> {
  const active = await prisma.liveRecording.findFirst({
    where: { liveClassId, status: "processing" },
    orderBy: { createdAt: "desc" },
  });
  if (!active) return null;

  // Queue the concatenation BEFORE stopping capture. The capture pipeline only
  // writes small chunks (a recording would play just ~5s); the concatenation
  // pipeline waits for capture to stop and then stitches them into ONE playable
  // mp4 under <s3Key>/final. Best-effort: a failure must never block stopping
  // the recording (playback falls back to the chunks, see resolveRecordingObjectKey).
  if (active.pipelineId && active.s3Key && outcome === "ready") {
    try {
      await startMediaConcatenation({
        pipelineId: active.pipelineId,
        s3Key: active.s3Key,
        recordingId: active.id,
      });
    } catch (e) {
      console.error("_finalizeRecording: startMediaConcatenation failed", active.id, e);
    }
  }

  // Stop the pipeline (idempotent inside stopMediaCapture). The pipeline runs in
  // the fixed pipeline region, so stop needs no per-call region. Never let a
  // stop failure block finalizing the row.
  if (active.pipelineId) {
    try { await stopMediaCapture(active.pipelineId); } catch (e) {
      console.error("_finalizeRecording: stopMediaCapture failed", active.id, e);
    }
  }

  // Actual recording duration (M6): from when the pipeline row was created to
  // now. Clamped to >= 0.
  const durationSec = Math.max(0, Math.round((Date.now() - active.createdAt.getTime()) / 1000));

  const updated = await prisma.liveRecording.update({
    where: { id: active.id },
    data: { status: outcome, duration: durationSec },
  });

  // On success, point the class at its latest recording key (signed on read).
  if (outcome === "ready") {
    try {
      await prisma.liveClass.update({
        where: { id: liveClassId },
        data: { recordingUrl: updated.s3Key },
      });
    } catch (e) {
      console.error("_finalizeRecording: set recordingUrl failed", liveClassId, e);
    }
    // Convert to HLS in the background. Wait ~2 min so the capture pipeline
    // has flushed its last chunks (the job re-checks that writes have settled).
    if (updated.s3Key) {
      try { queueRecordingHls({ id: updated.id, s3Key: updated.s3Key }, 2 * 60 * 1000); } catch { /* best-effort */ }
    }
  }

  return updated;
}

/**
 * Stop recording (host action). Stops the active pipeline and flips the
 * recording → "ready", also setting LiveClass.recordingUrl to the stored key
 * (served as a signed URL on read). Idempotent: no active recording = success.
 */
export async function stopRecording(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<RecordingDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const isHost = liveClass.hostUserId === opts.requesterId;
  if (!isHost && !(await isCourseInstructor(opts.requesterId, liveClass.courseId))) {
    return fail(403, "Only the instructor can stop recording.");
  }

  // Finalize via the shared core (stop pipeline + status 'ready' + duration +
  // recordingUrl). No active recording → idempotent success (nothing to stop).
  const updated = await _finalizeRecording(liveClass.id, "ready");
  if (!updated) return fail(409, "No active recording to stop.");

  const url = await safeSignRecording(updated.s3Key);
  return ok(toRecordingDTO(updated, url, getRecordingHlsStatus(updated.id)));
}

/**
 * List a class's recordings with time-limited signed URLs. Access: host,
 * instructor, or enrolled student (recordings are course content for members).
 */
export async function listRecordings(opts: {
  requesterId: string;
  liveClassId: string;
}): Promise<ServiceResult<{ recordings: RecordingDTO[] }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to these recordings.");

  const rows = await prisma.liveRecording.findMany({
    where: { liveClassId: liveClass.id, status: { not: "deleted" } },
    orderBy: { createdAt: "asc" },
  });

  const recordings = await Promise.all(
    rows.map(async (r) => {
      // Only finished recordings are playable (HLS stream, or the full MP4 if AWS made one).
      const [url, hlsStatus] = r.status === "ready"
        ? await Promise.all([safeSignRecording(r.s3Key), recordingHlsState(r)])
        : [null, "pending" as RecordingHlsStatus];
      return toRecordingDTO(r, url, hlsStatus);
    })
  );

  return ok({ recordings });
}

/** One class's recordings within the grouped "my recordings" tree (P11). */
export interface MyRecordingClassDTO {
  classId: string;
  title: string;
  endedAt: string | null;
  recordings: RecordingDTO[];
  canDelete: boolean; // true only for the class host
}

/** One course bucket in the grouped "my recordings" tree (P11). */
export interface MyRecordingCourseDTO {
  courseId: string;
  courseTitle: string;
  classes: MyRecordingClassDTO[];
}

/**
 * Aggregate every recording the requesting user may watch, grouped as
 * Course → Class → Recording (P11 — desktop "Recordings" library).
 *
 * Scope (role-aware, derived server-side — never trusted from the client):
 *   • STUDENT: recordings from the classes of their ENROLLED courses.
 *   • HOST/instructor: recordings from the classes they HOST (their courses).
 *   • A user who is both simply sees the union (de-duplicated by class).
 *
 * Only ENDED classes with a READY recording are returned (processing/failed
 * ones are skipped — nothing unplayable is ever listed). URLs are time-limited
 * signed S3 links, reusing the exact same signer as the per-class endpoint
 * (safeSignRecording) — no new S3 logic, no duplication. Read-only; touches
 * only the live-* tables + Course titles (isolation preserved).
 */
export async function listMyRecordings(opts: {
  requesterId: string;
}): Promise<ServiceResult<{ courses: MyRecordingCourseDTO[] }>> {
  // Resolve the set of classes this user can see recordings for:
  //   enrolled courses' classes  ∪  classes they host.
  const enrolledCourseIds = await getEnrolledCourseIds(opts.requesterId);

  const classRows = await prisma.liveClass.findMany({
    where: {
      status: "ended",
      OR: [
        enrolledCourseIds.length ? { courseId: { in: enrolledCourseIds } } : undefined,
        { hostUserId: opts.requesterId },
      ].filter(Boolean) as object[],
    },
    select: { id: true, courseId: true, title: true, endedAt: true, hostUserId: true },
    orderBy: { endedAt: "desc" },
  });
  if (classRows.length === 0) return ok({ courses: [] });

  // Fetch READY recordings for those classes in ONE query (no N+1).
  const classIds = classRows.map((c) => c.id);
  const recRows = await prisma.liveRecording.findMany({
    where: { liveClassId: { in: classIds }, status: "ready" },
    orderBy: { createdAt: "asc" },
  });
  if (recRows.length === 0) return ok({ courses: [] });

  // Sign playback URLs (best-effort per row — one bad key never breaks the list).
  const recByClass = new Map<string, RecordingDTO[]>();
  await Promise.all(
    recRows.map(async (r) => {
      const [url, hlsStatus] = await Promise.all([safeSignRecording(r.s3Key), recordingHlsState(r)]);
      // List it when it can play (HLS ready / full MP4) OR is being prepared
      // (shown as "Processing…"). Only recordings that failed with no playable
      // file are hidden.
      if (!url && hlsStatus === "failed") return;
      const dto = toRecordingDTO(r, url, hlsStatus);
      const arr = recByClass.get(r.liveClassId) || [];
      arr.push(dto);
      recByClass.set(r.liveClassId, arr);
    })
  );

  // Resolve course titles once (read-only; no relation = isolation preserved).
  const uniqueCourseIds = [...new Set(classRows.map((c) => c.courseId))];
  const courses = await prisma.course.findMany({
    where: { id: { in: uniqueCourseIds } },
    select: { id: true, title: true },
  });
  const titleMap = new Map(courses.map((c) => [c.id, c.title]));

  // Build the Course → Class → Recording tree, keeping only classes that
  // actually have a signed recording. Course order follows most-recent class.
  const courseMap = new Map<string, MyRecordingCourseDTO>();
  for (const c of classRows) {
    const recs = recByClass.get(c.id);
    if (!recs || recs.length === 0) continue; // no playable recording → skip class

    let bucket = courseMap.get(c.courseId);
    if (!bucket) {
      bucket = {
        courseId: c.courseId,
        courseTitle: titleMap.get(c.courseId) || "Course",
        classes: [],
      };
      courseMap.set(c.courseId, bucket);
    }
    bucket.classes.push({
      classId: c.id,
      title: c.title || "Live Class",
      endedAt: c.endedAt ? c.endedAt.toISOString() : null,
      recordings: recs,
      canDelete: c.hostUserId === opts.requesterId,
    });
  }

  return ok({ courses: [...courseMap.values()] });
}

type LiveRecordingRow = {
  id: string;
  liveClassId: string;
  status: string;
  duration: number | null;
  createdAt: Date;
  s3Key: string; // needed to sign a playback URL after finalize (Phase 8)
};

function toRecordingDTO(
  r: LiveRecordingRow,
  url: string | null,
  hlsStatus: RecordingHlsStatus = "pending"
): RecordingDTO {
  return {
    id: r.id,
    liveClassId: r.liveClassId,
    status: r.status,
    duration: r.duration,
    createdAt: r.createdAt.toISOString(),
    url,
    hlsStatus,
  };
}

/**
 * HLS state for a READY recording; kicks off the conversion if it hasn't
 * happened yet (deduped — safe to call on every list). Never throws.
 */
async function recordingHlsState(r: { id: string; s3Key: string; status: string }): Promise<RecordingHlsStatus> {
  if (r.status !== "ready") return "pending";
  try {
    if (await isRecordingHlsReady(r.id)) return "ready";
    queueRecordingHls({ id: r.id, s3Key: r.s3Key });
    return getRecordingHlsStatus(r.id);
  } catch {
    return "pending";
  }
}

/**
 * Delete a recording (HOST ONLY — the account that hosts the class).
 *  • S3: removes the recording's video files (raw capture + HLS stream).
 *  • DB: the row is NOT removed — it is marked status "deleted", so it vanishes
 *    from every list/player (they only show "ready") while keeping an audit
 *    trail. If the class pointed at this recording, it is re-pointed to the
 *    latest remaining one (or cleared).
 * Only finished ("ready") recordings can be deleted (not one still recording).
 */
export async function deleteRecording(opts: {
  requesterId: string;
  liveClassId: string;
  recordingId: string;
}): Promise<ServiceResult<{ deleted: true }>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, hostUserId: true, recordingUrl: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");
  if (liveClass.hostUserId !== opts.requesterId) {
    return fail(403, "Only the host of this class can delete its recordings.");
  }

  const rec = await prisma.liveRecording.findFirst({
    where: { id: opts.recordingId, liveClassId: liveClass.id },
    select: { id: true, s3Key: true, status: true, pipelineId: true },
  });
  if (!rec || rec.status === "deleted") return fail(404, "Recording not found.");

  // Still capturing (DB "processing", e.g. stuck after a crash): stop the Chime
  // capture pipeline first so it stops writing new files (idempotent — an
  // already-gone pipeline counts as stopped).
  if (rec.status === "processing" && rec.pipelineId) {
    try { await stopMediaCapture(rec.pipelineId); } catch (e) {
      console.error("deleteRecording: stopMediaCapture failed", rec.id, e);
    }
  }

  // Removes S3 files AND cancels any HLS conversion in progress (kills ffmpeg).
  const media = await deleteRecordingMedia({ id: rec.id, s3Key: rec.s3Key });
  if (!media.ok) return fail(502, "Could not delete the recording files. Please try again.");

  await prisma.liveRecording.update({ where: { id: rec.id }, data: { status: "deleted" } });

  if (liveClass.recordingUrl && liveClass.recordingUrl === rec.s3Key) {
    const latest = await prisma.liveRecording.findFirst({
      where: { liveClassId: liveClass.id, status: "ready" },
      orderBy: { createdAt: "desc" },
      select: { s3Key: true },
    });
    try {
      await prisma.liveClass.update({
        where: { id: liveClass.id },
        data: { recordingUrl: latest?.s3Key ?? null },
      });
    } catch (e) {
      console.error("deleteRecording: re-point recordingUrl failed", liveClass.id, e);
    }
  }

  return ok({ deleted: true });
}

/** Chat + reactions of a recording, positioned on the video timeline. */
export interface RecordingReplayDTO {
  chat: {
    id: string;
    senderName: string;
    senderRole: string;
    message: string;
    offsetSec: number; // seconds from the start of the recording video
  }[];
  reactions: { emoji: string; offsetSec: number }[];
}

/**
 * Replay data for a recording: the class chat and floating reactions that
 * happened while it was recording, each with its position (seconds) in the
 * video — the player shows them in sync, like a live-chat replay. Read-only.
 * Access: same as watching the recording (host, instructor, enrolled student).
 */
export async function getRecordingReplay(opts: {
  requesterId: string;
  liveClassId: string;
  recordingId: string;
}): Promise<ServiceResult<RecordingReplayDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to this recording.");

  const rec = await prisma.liveRecording.findFirst({
    where: { id: opts.recordingId, liveClassId: liveClass.id },
    select: { id: true, s3Key: true, status: true, createdAt: true, duration: true },
  });
  if (!rec || rec.status !== "ready") return fail(404, "Recording not found.");

  // Video time 0 = first captured chunk (falls back to when recording started).
  const timeline = await getRecordingTimeline(rec);
  const startMs = timeline.startMs ?? rec.createdAt.getTime();
  const durMs = Math.max(0, (rec.duration ?? 0) * 1000);
  // Recording window (+ small margins for clock skew between server and Chime).
  const fromMs = Math.min(startMs, rec.createdAt.getTime()) - 5_000;
  const toMs = (durMs > 0 ? rec.createdAt.getTime() + durMs : Date.now()) + 60_000;
  const toOffset = (ms: number) => Math.max(0, Math.round(((ms - startMs) / 1000) * 10) / 10);

  const rows = await prisma.liveChatMessage.findMany({
    where: {
      liveClassId: liveClass.id,
      createdAt: { gte: new Date(fromMs), lte: new Date(toMs) },
    },
    orderBy: { createdAt: "asc" },
    take: 2000,
    select: { id: true, senderId: true, senderRole: true, message: true, messageType: true, createdAt: true, removedAt: true },
  });

  const senderIds = [...new Set(rows.map((r) => r.senderId))];
  const users = senderIds.length
    ? await prisma.user.findMany({ where: { id: { in: senderIds } }, select: { id: true, name: true } })
    : [];
  const names = new Map(users.map((u) => [u.id, u.name || "User"]));

  return ok({
    chat: rows
      // A message support removed is left out of the replay completely.
      .filter((r) => r.messageType !== "SYSTEM" && !r.removedAt)
      .map((r) => ({
        id: r.id,
        senderName: names.get(r.senderId) || "User",
        senderRole: r.senderRole,
        message: r.message,
        offsetSec: toOffset(r.createdAt.getTime()),
      })),
    reactions: timeline.reactions
      .filter((x) => x.atMs >= fromMs && x.atMs <= toMs)
      .map((x) => ({ emoji: x.emoji, offsetSec: toOffset(x.atMs) })),
  });
}

/** HLS playback auth for a recording (same CloudFront-cookie model as lessons). */
export interface RecordingHlsAuthDTO {
  hlsReady: boolean;
  hlsStatus: RecordingHlsStatus;
  masterUrl: string | null;
  cookies: CloudFrontCookies | null;
  expiresIn: number;
}

const RECORDING_COOKIE_TTL_SECONDS = 4 * 60 * 60; // 4h — same as lessons

/**
 * Return the HLS master URL + CloudFront signed cookies (scoped to ONLY this
 * recording's hls/live-<id>/ folder) so the client can stream it chunk by chunk.
 * Access: host, instructor, or enrolled student of the class's course.
 */
export async function getRecordingHlsAuth(opts: {
  requesterId: string;
  liveClassId: string;
  recordingId: string;
}): Promise<ServiceResult<RecordingHlsAuthDTO>> {
  const liveClass = await prisma.liveClass.findUnique({
    where: { id: opts.liveClassId },
    select: { id: true, courseId: true, hostUserId: true },
  });
  if (!liveClass) return fail(404, "Live class not found.");

  const access = await resolveJoinAccess(opts.requesterId, {
    courseId: liveClass.courseId,
    hostUserId: liveClass.hostUserId,
  });
  if (!access.allowed) return fail(403, "You don't have access to this recording.");

  const rec = await prisma.liveRecording.findFirst({
    where: { id: opts.recordingId, liveClassId: liveClass.id },
    select: { id: true, s3Key: true, status: true },
  });
  if (!rec || rec.status !== "ready") return fail(404, "Recording not found.");

  const notReady = (s: RecordingHlsStatus): ServiceResult<RecordingHlsAuthDTO> =>
    ok({ hlsReady: false, hlsStatus: s, masterUrl: null, cookies: null, expiresIn: 0 });

  if (!isCloudFrontConfigured()) return notReady("pending");

  const status = await recordingHlsState(rec);
  if (status !== "ready") return notReady(status);

  const prefix = recordingHlsPrefix(rec.id);
  const cookies = getCloudFrontSignedCookies(prefix, RECORDING_COOKIE_TTL_SECONDS);
  if (!cookies) return notReady("pending");

  return ok({
    hlsReady: true,
    hlsStatus: "ready",
    masterUrl: getHlsMasterUrl(prefix),
    cookies,
    expiresIn: RECORDING_COOKIE_TTL_SECONDS,
  });
}

/**
 * Sign a recording for playback — the SAME delivery route as course videos
 * (S3 → CloudFront → client).
 *
 * Two fixes over the old version, which caused the "spinner then nothing / 404"
 * bug:
 *  1) REAL object, not the prefix. The stored `s3Key` is the Chime pipeline
 *     OUTPUT PREFIX (e.g. "live-recordings/<classId>") — Chime never writes a
 *     single file there (media is chunked into audio/ + video/, or combined
 *     under composited-video/). Signing the bare prefix always 404s. So if the
 *     key isn't already an .mp4, we resolve the actual playable .mp4 object
 *     under it (resolveRecordingObjectKey).
 *  2) CloudFront-aware. We route the resolved key through getSignedFileUrlFromUrl
 *     — the SAME choke point course videos use — so when CloudFront is
 *     configured the recording is served from the CDN edge (signed CF URL);
 *     otherwise it cleanly falls back to an S3 presigned URL.
 *
 * Best-effort: any failure yields null (API stays resilient; the client shows
 * "processing" instead of a broken player).
 */
async function safeSignRecording(s3Key: string): Promise<string | null> {
  if (!s3Key) return null;
  try {
    // Resolve the real playable object if we were handed a prefix/folder.
    let objectKey: string | null = s3Key;
    if (!s3Key.toLowerCase().endsWith(".mp4")) {
      objectKey = await resolveRecordingObjectKey(s3Key);
    }
    if (!objectKey) return null; // nothing playable yet (still processing)
    // Only ever hand out the FULL-length file (AWS concatenation output under
    // final/). A raw capture chunk is ~5s long — that was the "recording plays
    // only 5 seconds" bug. Without a full file, clients stream the HLS version.
    if (!objectKey.includes("/final/")) return null;

    // Deliver via the shared S3→CloudFront signer (same as course videos).
    return await getSignedFileUrlFromUrl(getPublicUrl(objectKey));
  } catch {
    return null;
  }
}
