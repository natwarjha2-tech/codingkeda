/**
 * READ-ONLY check: is this account ready for the Google Play / App Store reviewer?
 * Writes nothing.
 *
 * Run (PowerShell, from codingkeda-nextjs):
 *   npx ts-node --transpile-only -r tsconfig-paths/register --compiler-options '{"module":"CommonJS","moduleResolution":"node"}' prisma/manual/check-review-account.ts reviewer@example.com
 *
 * Checks what would stop a reviewer from seeing the app:
 *  - the account exists, is a student and is not waiting for deletion
 *  - parent verification / profile is complete (else lessons, Codo, chat, code editor are locked)
 *  - at least one course is active (not expired)
 *  - the device limit exemption (DEVICE_LIMIT_EXEMPT_USER_IDS) is set for it
 */
/* eslint-disable @typescript-eslint/no-require-imports */
import * as fs from "fs";
import * as path from "path";

// Load .env before anything opens the database.
for (const f of [".env", ".env.local"]) {
  const p = path.join(__dirname, "..", "..", f);
  if (!fs.existsSync(p)) continue;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*["']?(.*?)["']?\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2];
  }
}

async function main() {
  const email = (process.argv[2] || "").trim().toLowerCase();
  if (!email) { console.error("Usage: … check-review-account.ts <email>"); process.exit(1); }

  const { prisma } = require("@/app/lib/prisma");
  const { getConsentState } = require("@/app/services/parent-consent.service");
  const { activeCourseIds } = require("@/app/lib/access");
  const { isDeletionPending } = require("@/app/services/account-deletion.service");

  const ok = (b: boolean) => (b ? "✅" : "❌");
  const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
  if (!user) { console.log(`❌ No account with email ${email}`); return; }

  console.log(`\nAccount: ${user.email}`);
  console.log(`User id: ${user.id}   (put this in DEVICE_LIMIT_EXEMPT_USER_IDS)`);
  // Students have role "user" (the default) — only admin accounts are wrong here.
  console.log(`${ok(user.role !== "admin" && user.role !== "super-admin")} Role: ${user.role}`);

  const exempt = (process.env.DEVICE_LIMIT_EXEMPT_USER_IDS || "").split(",").map((x) => x.trim()).includes(user.id);
  console.log(`${ok(exempt)} Device limit exemption in this machine's .env${exempt ? "" : " (set it on the live server too)"}`);

  const pendingDeletion: boolean = await isDeletionPending(user.id);
  console.log(`${ok(!pendingDeletion)} Not waiting for deletion`);

  const c = await getConsentState(user.id);
  console.log(`${ok(!!c.verified && !c.blocked)} Parent verification: verified=${c.verified} required=${c.required} blocked=${c.blocked}`);
  console.log(`${ok(!!c.profile?.verified)} Profile complete${c.profile?.missing?.length ? ` — missing: ${c.profile.missing.join(", ")}` : ""}`);

  const active: string[] = await activeCourseIds(user.id);
  const courses = active.length
    ? await prisma.course.findMany({ where: { id: { in: active } }, select: { title: true } })
    : [];
  console.log(`${ok(active.length > 0)} Active courses: ${courses.map((x: { title: string }) => x.title).join(", ") || "none"}`);
  // Every enrollment, active or not, so an expired one is easy to spot.
  const all = await prisma.enrollment.findMany({
    where: { userId: user.id },
    select: { expiresAt: true, course: { select: { title: true } } },
  });
  if (!all.length) console.log("   (no enrollments at all for this account)");
  for (const e of all as { expiresAt: Date | null; course: { title: string } | null }[]) {
    const state = !e.expiresAt ? "no expiry" : e.expiresAt > new Date() ? `expires ${e.expiresAt.toISOString().slice(0, 10)}` : `EXPIRED ${e.expiresAt.toISOString().slice(0, 10)}`;
    console.log(`   - ${e.course?.title ?? "(deleted course)"}: ${state}`);
  }

  const devices = await prisma.studentDevice.count({ where: { userId: user.id, revokedAt: null } });
  console.log(`ℹ️  Registered devices now: ${devices}`);
  console.log("");
  await prisma.$disconnect();
}

main().catch((e) => { console.error("❌", e); process.exit(1); });
