/**
 * RESTORE the Code Arena problems from a Neon point-in-time branch.
 *
 * Why: the hidden "Coding Practice" course (module "Practice Problems", lesson
 * "Coding Practice Problems") was deleted, and the delete cascaded to all its
 * exercises (the Code Arena problems), their test cases and submissions. The
 * course-delete route also removed coin transactions / achievements / weekly
 * streaks linked to that course or lesson.
 *
 * What it does: copies ONLY those rows from SOURCE (a Neon branch restored to a
 * time before the deletion) into TARGET (the live database), with their
 * ORIGINAL ids, so existing coin rewards ("Coding:<exerciseId> …") stay linked.
 *
 * SAFE:
 *  - Dry run by default: prints what it would copy and writes nothing.
 *  - Insert-only: a row whose id already exists in TARGET is skipped. Nothing
 *    is ever updated or deleted.
 *  - A row that can't be inserted (e.g. its student was deleted since) is
 *    skipped and reported; the rest continue.
 *
 * Run (PowerShell, from codingkeda-nextjs):
 *   $env:SOURCE_DATABASE_URL = "<connection string of the Neon restore branch>"
 *   npx ts-node --compiler-options '{"module":"CommonJS"}' prisma/manual/restore-code-arena.ts          # dry run
 *   npx ts-node --compiler-options '{"module":"CommonJS"}' prisma/manual/restore-code-arena.ts --apply  # write
 * TARGET is DATABASE_URL from .env (the live database).
 */
import { Prisma, PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";

const APPLY = process.argv.includes("--apply");
const COURSE_TITLE = "Coding Practice";
const LESSON_TITLE = "Coding Practice Problems";

function targetUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  const env = fs.readFileSync(path.join(__dirname, "..", "..", ".env"), "utf8");
  const m = env.match(/^\s*DATABASE_URL\s*=\s*["']?([^"'\r\n]+)["']?/m);
  if (!m) throw new Error("DATABASE_URL not found in .env");
  return m[1];
}

const sourceUrl = process.env.SOURCE_DATABASE_URL;
if (!sourceUrl) {
  console.error("❌ Set SOURCE_DATABASE_URL to the Neon restore branch connection string first.");
  process.exit(1);
}
const tUrl = targetUrl();
if (sourceUrl === tUrl) {
  console.error("❌ SOURCE_DATABASE_URL is the live database. It must be the restore branch.");
  process.exit(1);
}

const src = new PrismaClient({ datasources: { db: { url: sourceUrl } } });
const dst = new PrismaClient({ datasources: { db: { url: tUrl } } });

// Json columns can't take a plain null in create() — Prisma needs DbNull.
const jsonFields = new Map<string, Set<string>>();
for (const m of Prisma.dmmf.datamodel.models) {
  jsonFields.set(m.name, new Set(m.fields.filter((f) => f.type === "Json").map((f) => f.name)));
}
function fixRow(model: string, row: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...row };
  for (const f of jsonFields.get(model) ?? []) if (out[f] === null) out[f] = Prisma.DbNull;
  return out;
}

type Delegate = {
  findMany: (a?: unknown) => Promise<Record<string, unknown>[]>;
  findUnique: (a: unknown) => Promise<unknown>;
  create: (a: unknown) => Promise<unknown>;
};
const d = (c: PrismaClient, key: string) => (c as unknown as Record<string, Delegate>)[key];

async function copy(model: string, key: string, rows: Record<string, unknown>[]) {
  let inserted = 0, existing = 0, failed = 0;
  for (const row of rows) {
    const there = await d(dst, key).findUnique({ where: { id: row.id } });
    if (there) { existing++; continue; }
    if (!APPLY) { inserted++; continue; }
    try {
      await d(dst, key).create({ data: fixRow(model, row) });
      inserted++;
    } catch (e) {
      failed++;
      console.warn(`   ⚠️  ${model} ${row.id} skipped: ${(e as Error).message.split("\n").pop()}`);
    }
  }
  console.log(`  ${model.padEnd(20)} found ${String(rows.length).padStart(4)} · ${APPLY ? "inserted" : "would insert"} ${inserted} · already there ${existing}${failed ? ` · failed ${failed}` : ""}`);
}

async function main() {
  console.log(APPLY ? "✍️  APPLY mode — writing to the live database (insert-only)\n" : "🔍 DRY RUN — nothing is written. Add --apply to write.\n");

  const courses = await d(src, "course").findMany({ where: { title: COURSE_TITLE } });
  if (courses.length === 0) {
    console.error(`❌ No "${COURSE_TITLE}" course in the source branch. Pick a restore time before the deletion.`);
    return;
  }
  const courseIds = courses.map((c) => c.id as string);
  const modules = await d(src, "module").findMany({ where: { courseId: { in: courseIds } } });
  const moduleIds = modules.map((m) => m.id as string);
  const lessons = await d(src, "lesson").findMany({ where: { moduleId: { in: moduleIds } } });
  const lessonIds = lessons.map((l) => l.id as string);
  const exercises = await d(src, "exercise").findMany({ where: { lessonId: { in: lessonIds } } });
  const exerciseIds = exercises.map((e) => e.id as string);

  console.log(`Source: course(s) ${courseIds.join(", ")} · lesson "${LESSON_TITLE}" present: ${lessons.some((l) => l.title === LESSON_TITLE) ? "yes" : "NO"} · ${exercises.length} exercises\n`);

  // Parents first, so foreign keys are satisfied.
  await copy("Course", "course", courses);
  await copy("Module", "module", modules);
  await copy("Lesson", "lesson", lessons);
  await copy("Exercise", "exercise", exercises);
  await copy("TestCase", "testCase", await d(src, "testCase").findMany({ where: { exerciseId: { in: exerciseIds } } }));
  await copy("ExerciseSubmission", "exerciseSubmission", await d(src, "exerciseSubmission").findMany({ where: { exerciseId: { in: exerciseIds } } }));
  // Rows the course-delete route removed explicitly (by lesson or course).
  await copy("CoinTransaction", "coinTransaction", await d(src, "coinTransaction").findMany({
    where: { OR: [{ lessonId: { in: lessonIds } }, { courseId: { in: courseIds } }] },
  }));
  await copy("Achievement", "achievement", await d(src, "achievement").findMany({
    where: { OR: [{ lessonId: { in: lessonIds } }, { courseId: { in: courseIds } }] },
  }));
  const streaks = await d(src, "weeklyStreak").findMany({
    where: { OR: [{ lessonId: { in: lessonIds } }, { courseId: { in: courseIds } }] },
  });
  await copy("WeeklyStreak", "weeklyStreak", streaks);
  if (streaks.length > 0) {
    await copy("WeeklyStreakAttempt", "weeklyStreakAttempt", await d(src, "weeklyStreakAttempt").findMany({
      where: { streakId: { in: streaks.map((s) => s.id as string) } },
    }));
  }

  console.log(APPLY ? "\n🎉 Done. Open Code Arena to check the problems are back." : "\nDry run finished. Run again with --apply to write.");
}

main()
  .catch((e) => { console.error("❌ Restore failed:", e); process.exitCode = 1; })
  .finally(async () => { await src.$disconnect(); await dst.$disconnect(); });
