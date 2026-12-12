import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { signToken, tokenTtlFor } from "@/app/lib/auth";
import { apiSuccess, apiError } from "@/app/lib/response";
import { logger } from "@/app/lib/logger";
import {
  checkStudentDevice, claimDevice, claimErrorResponse, isStudentRole, parseDevice,
} from "@/app/services/student-device.service";

/**
 * POST /api/auth/device   body: { device: { id, kind, name, platform, appVersion } }
 *
 * Called by the apps when they start with a saved sign-in, and by the website
 * right after a Google sign-in or an app-to-website handoff.
 *  - Token already tied to this device → checks it was not replaced/unlinked.
 *  - Token without a device → registers this device and returns a NEW token tied
 *    to it. If that kind of device is full: apps get 401 DEVICE_REVOKED (they send
 *    the student to the sign-in screen); the website (body `choose: true`) gets 409
 *    DEVICE_LIMIT with the device list, and retries with `replaceDeviceId`.
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    if (!isStudentRole(user!.role)) return apiSuccess({ ok: true });

    const body = await req.json().catch(() => ({}));
    const device = parseDevice((body as { device?: unknown }).device);
    if (!device) return apiError(400, "Device details are missing.");

    if (user!.did) {
      if (user!.did !== device.id) {
        return NextResponse.json(
          { success: false, code: "DEVICE_REVOKED", message: "Please sign in again on this device." },
          { status: 401 },
        );
      }
      const revoked = await checkStudentDevice(user);
      if (revoked) return revoked;
      return apiSuccess({ ok: true });
    }

    // Sign-in without a device (older token, Google or app-to-website handoff): bind it now.
    // The website sends `choose` so it can show the device list; the apps never switch from here.
    const b = body as { choose?: unknown; replaceDeviceId?: unknown };
    const replaceDeviceId = typeof b.replaceDeviceId === "string" ? b.replaceDeviceId.slice(0, 100) : undefined;
    const interactive = b.choose === true || !!replaceDeviceId;
    const claim = await claimDevice({ id: user!.userId, role: user!.role }, device, { replace: false, replaceDeviceId });
    if (!claim.ok) {
      if (claim.code === "DEVICE_LIMIT" && !interactive) {
        return NextResponse.json(
          { success: false, code: "DEVICE_REVOKED", message: `${claim.message} Please sign in again to choose.` },
          { status: 401 },
        );
      }
      return claimErrorResponse(claim);
    }
    const dbUser = await prisma.user.findUnique({ where: { id: user!.userId }, select: { email: true, role: true } });
    if (!dbUser) return apiError(401, "Unauthorized. Please login.");
    const token = signToken({ userId: user!.userId, email: dbUser.email, role: dbUser.role, did: claim.did }, tokenTtlFor(dbUser.role));
    return apiSuccess({ ok: true, token });
  } catch (err) {
    logger.error("auth-device", "error", { error: err instanceof Error ? err.message : "unknown" });
    return apiError(500, "Internal server error.");
  }
}
