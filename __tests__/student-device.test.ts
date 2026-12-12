/**
 * Unit tests: student device limit (claimDevice, groups, chosen-device switch).
 * Everything is mocked, so the production database is never touched.
 */

jest.mock("@/app/lib/prisma", () => {
  const p: Record<string, unknown> = {
    $executeRaw: jest.fn(),
    user: { findUnique: jest.fn() },
    studentDevice: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn(), upsert: jest.fn(), updateMany: jest.fn() },
    studentDeviceEvent: { create: jest.fn(), findFirst: jest.fn(), count: jest.fn() },
  };
  p.$transaction = jest.fn();
  return { prisma: p };
});
jest.mock("@/app/lib/mail", () => ({ sendEmail: jest.fn() }));
jest.mock("@/app/lib/logger", () => ({ logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn() } }));
jest.mock("@/app/services/account-deletion.service", () => ({ isDeletionPending: jest.fn() }));

import { prisma } from "@/app/lib/prisma";
import { claimDevice, deviceSettings, groupOf, parseDevice, type DeviceInfo } from "@/app/services/student-device.service";

/* eslint-disable @typescript-eslint/no-explicit-any */
const db = prisma as any;

const USER = { id: "u1", role: "user" };
const phone = (id: string): DeviceInfo => ({ id, kind: "mobile", name: `Phone ${id}`, platform: "android", appVersion: "1" });
const computer = (id: string): DeviceInfo => ({ id, kind: "desktop", name: `PC ${id}`, platform: "windows", appVersion: "1" });
const browser = (id: string): DeviceInfo => ({ id, kind: "desktop", name: `Chrome ${id}`, platform: "web", appVersion: "web" });

/** A registered row, as the database would return it. */
const row = (deviceId: string, kind: string, platform: string, minutesAgo: number) => ({
  id: `row-${deviceId}`, userId: "u1", kind, deviceId, name: `Dev ${deviceId}`, platform,
  lastSeenAt: new Date(Date.now() - minutesAgo * 60_000), revokedAt: null,
});

beforeEach(() => {
  for (const k of ["DEVICE_LIMIT_ENABLED", "DEVICE_LIMIT_MODE", "DEVICE_SWITCH_LIMIT", "DEVICE_MAX_MOBILE", "DEVICE_MAX_DESKTOP", "DEVICE_MAX_WEB", "DEVICE_LIMIT_BLOCK_OLD_APPS"]) {
    delete process.env[k];
  }
  db.$transaction.mockImplementation((cb: (tx: unknown) => unknown) => cb(db));
  db.$executeRaw.mockResolvedValue(0);
  db.user.findUnique.mockResolvedValue(null);
  db.studentDevice.findUnique.mockResolvedValue(null);
  db.studentDevice.findMany.mockResolvedValue([]);
  db.studentDevice.upsert.mockResolvedValue({});
  db.studentDevice.update.mockResolvedValue({});
  db.studentDevice.updateMany.mockResolvedValue({ count: 1 });
  db.studentDeviceEvent.create.mockResolvedValue({});
  db.studentDeviceEvent.findFirst.mockResolvedValue(null);
  db.studentDeviceEvent.count.mockResolvedValue(0);
});

describe("settings and groups", () => {
  it("defaults: 2 phones, 2 desktops, 2 browsers, 5 switches per 30 days", () => {
    expect(deviceSettings()).toMatchObject({ maxMobile: 2, maxDesktop: 2, maxWeb: 2, switchLimit: 5, windowDays: 30, mode: "per-kind" });
  });

  it("groupOf: browsers are their own group, apps keep their kind", () => {
    expect(groupOf(browser("b"))).toBe("web");
    expect(groupOf(phone("p"))).toBe("mobile");
    expect(groupOf(computer("c"))).toBe("desktop");
  });

  it("parseDevice keeps the web platform and rejects bad ids", () => {
    expect(parseDevice({ id: "w-12345678", kind: "desktop", platform: "web", name: "x" })).toMatchObject({ platform: "web" });
    expect(parseDevice({ id: "short", kind: "desktop" })).toBeNull();
  });
});

describe("claimDevice: registering", () => {
  it("admins are never limited and the database is not touched", async () => {
    const r = await claimDevice({ id: "a", role: "admin" }, phone("phone-0001"));
    expect(r).toEqual({ ok: true });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it("registers the first phone", async () => {
    const r = await claimDevice(USER, phone("phone-0001"));
    expect(r).toEqual({ ok: true, did: "phone-0001" });
    expect(db.studentDevice.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ kind: "mobile", deviceId: "phone-0001" }) }));
  });

  it("a browser now takes a website slot (stored with kind web)", async () => {
    const r = await claimDevice(USER, browser("w-browser-1"));
    expect(r).toEqual({ ok: true, did: "w-browser-1" });
    expect(db.studentDevice.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ kind: "web" }) }));
    const where = db.studentDevice.findMany.mock.calls[0][0].where;
    expect(JSON.stringify(where)).toContain('"platform":"web"');
  });

  it("allows a second device in each group", async () => {
    db.studentDevice.findMany.mockResolvedValue([row("p1", "mobile", "android", 10)]);
    expect((await claimDevice(USER, phone("phone-0002"))).ok).toBe(true);
    db.studentDevice.findMany.mockResolvedValue([row("c1", "desktop", "windows", 10)]);
    expect((await claimDevice(USER, computer("pc-0000002"))).ok).toBe(true);
    db.studentDevice.findMany.mockResolvedValue([row("w1", "web", "web", 10)]);
    expect((await claimDevice(USER, browser("w-browser-2"))).ok).toBe(true);
  });

  it("a device that is already registered signs in without any limit check", async () => {
    db.studentDevice.findUnique.mockResolvedValue({ id: "r", revokedAt: null });
    const r = await claimDevice(USER, phone("phone-0001"));
    expect(r).toEqual({ ok: true, did: "phone-0001" });
    expect(db.studentDevice.findMany).not.toHaveBeenCalled();
  });

  it("device limit off: lets everything in", async () => {
    process.env.DEVICE_LIMIT_ENABLED = "false";
    expect(await claimDevice(USER, phone("phone-0001"))).toEqual({ ok: true, did: "phone-0001" });
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe("claimDevice: limit reached", () => {
  const twoPhones = () => [row("p-old", "mobile", "android", 500), row("p-new", "mobile", "android", 5)];

  it("returns 409 DEVICE_LIMIT with the device list, newest first", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    const r = await claimDevice(USER, phone("phone-0003"));
    expect(r).toMatchObject({ ok: false, status: 409, code: "DEVICE_LIMIT", group: "mobile", max: 2, switchesLeft: 5 });
    if (r.ok === false) {
      expect(r.devices?.map((d) => d.deviceId)).toEqual(["p-new", "p-old"]);
      expect(r.message).toMatch(/phones or tablets/);
      expect(r.message).toMatch(/Use this phone instead/);
    }
    expect(db.studentDevice.updateMany).not.toHaveBeenCalled();
    expect(db.studentDevice.upsert).not.toHaveBeenCalled();
  });

  it("names the group in the alert: desktop and website", async () => {
    db.studentDevice.findMany.mockResolvedValue([row("c1", "desktop", "windows", 9), row("c2", "desktop", "mac", 3)]);
    const d = await claimDevice(USER, computer("pc-0000003"));
    expect(d.ok === false && d.message).toMatch(/Use this desktop instead/);
    db.studentDevice.findMany.mockResolvedValue([row("w1", "web", "web", 9), row("w2", "web", "web", 3)]);
    const w = await claimDevice(USER, browser("w-browser-3"));
    expect(w.ok === false && w.message).toMatch(/Use this website instead/);
    expect(w.ok === false && w.group).toBe("web");
  });

  it("the chosen device is signed out and this one is registered", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    const r = await claimDevice(USER, phone("phone-0003"), { replaceDeviceId: "p-new" });
    expect(r).toEqual({ ok: true, did: "phone-0003" });
    expect(db.studentDevice.updateMany).toHaveBeenCalledWith({
      where: { id: { in: ["row-p-new"] } },
      data: expect.objectContaining({ revokedBy: "switch" }),
    });
    expect(db.studentDevice.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ kind: "mobile", deviceId: "phone-0003" }) }));
    expect(db.studentDeviceEvent.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: "switch", kind: "mobile" }) });
  });

  it("an id that is not one of this student's active devices in this group is refused, nothing changes", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    const r = await claimDevice(USER, phone("phone-0003"), { replaceDeviceId: "someone-elses-device" });
    expect(r).toMatchObject({ ok: false, status: 409, code: "DEVICE_LIMIT" });
    expect(db.studentDevice.updateMany).not.toHaveBeenCalled();
    expect(db.studentDevice.upsert).not.toHaveBeenCalled();
  });

  it("old apps (replace: true) still sign out the least recently used device", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    const r = await claimDevice(USER, phone("phone-0003"), { replace: true });
    expect(r.ok).toBe(true);
    expect(db.studentDevice.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ["row-p-old"] } } }));
  });

  it("after 5 switches in the window: 403 DEVICE_SWITCH_LIMIT, nothing changes", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    db.studentDeviceEvent.count.mockResolvedValue(5);
    const r = await claimDevice(USER, phone("phone-0003"), { replaceDeviceId: "p-old" });
    expect(r).toMatchObject({ ok: false, status: 403, code: "DEVICE_SWITCH_LIMIT", switchesLeft: 0, group: "mobile" });
    expect(db.studentDevice.updateMany).not.toHaveBeenCalled();
  });

  it("the switch count is per group", async () => {
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    await claimDevice(USER, phone("phone-0003"));
    expect(db.studentDeviceEvent.count.mock.calls[0][0].where).toMatchObject({ userId: "u1", action: "switch", kind: "mobile" });
  });

  it("DEVICE_SWITCH_LIMIT=0 keeps old behaviour: contact support", async () => {
    process.env.DEVICE_SWITCH_LIMIT = "0";
    db.studentDevice.findMany.mockResolvedValue(twoPhones());
    const r = await claimDevice(USER, phone("phone-0003"));
    expect(r).toMatchObject({ ok: false, status: 403, code: "DEVICE_SWITCH_LIMIT" });
  });

  it("repairs leftover extras: signs out the chosen device and enough others", async () => {
    // 3 registered phones but only 2 allowed (an older, looser limit): 2 must go.
    db.studentDevice.findMany.mockResolvedValue([row("a", "mobile", "android", 300), row("b", "mobile", "android", 200), row("c", "mobile", "android", 10)]);
    const r = await claimDevice(USER, phone("phone-0004"), { replaceDeviceId: "c" });
    expect(r.ok).toBe(true);
    const ids = db.studentDevice.updateMany.mock.calls[0][0].where.id.in;
    expect(ids).toContain("row-c");
    expect(ids).toHaveLength(2);
  });
});

describe("claimDevice: failures", () => {
  it("never blocks sign-in because of a database problem", async () => {
    db.$transaction.mockRejectedValue(new Error("db down"));
    expect(await claimDevice(USER, phone("phone-0001"))).toEqual({ ok: true });
  });

  it("app versions without a device are allowed unless blocked", async () => {
    expect(await claimDevice(USER, null)).toEqual({ ok: true });
    process.env.DEVICE_LIMIT_BLOCK_OLD_APPS = "true";
    expect(await claimDevice(USER, null)).toMatchObject({ ok: false, code: "APP_UPDATE_REQUIRED" });
  });
});
