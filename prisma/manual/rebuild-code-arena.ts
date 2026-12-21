/**
 * REBUILD the Code Arena problems from git (when a Neon point-in-time restore is not possible).
 *
 * Why: the hidden "Coding Practice" course (module "Practice Problems", lesson
 * "Coding Practice Problems") was deleted in the admin panel, and the delete cascaded to
 * all Code Arena problems and their test cases.
 *
 * Source: prisma/manual/code-arena-problems.json — the original 33 problems exactly as
 * they were first added (git 2109730~1:app/api/coding-problems/route.ts), mapped to the
 * database the same way as prisma/seed-problems.ts, plus the best solutions from
 * prisma/update-solutions.ts (newer) and prisma/seed-solutions.ts.
 *
 * Original ids: a problem a student earned coins on keeps its ORIGINAL id (read from the
 * "Coding:<id> — Code Arena — <title> (<difficulty>)" coin rewards), so past rewards link
 * again and nobody is paid twice for the same problem.
 *
 * SAFE:
 *  - Dry run by default: prints what it would do and writes nothing.
 *  - Insert-only: the course / module / lesson are reused when they exist, and a problem
 *    whose title is already in the lesson is skipped. Nothing is updated or deleted.
 *
 * Run (PowerShell, from codingkeda-nextjs; uses DATABASE_URL from .env):
 *   npx ts-node --compiler-options '{\"module\":\"CommonJS\"}' prisma/manual/rebuild-code-arena.ts          # dry run
 *   npx ts-node --compiler-options '{\"module\":\"CommonJS\"}' prisma/manual/rebuild-code-arena.ts --apply  # write
 */
import { Prisma, PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";
import { parseCodingReason, CODING_PREFIX, PRACTICE_LESSON_TITLE } from "../../app/lib/coding-rewards";

const APPLY = process.argv.includes("--apply");
const prisma = new PrismaClient();

type Problem = {
  order: number; id: string; title: string; description: string; difficulty: string;
  defaultLanguage?: string; starterCode?: unknown; hints?: string[];
  inputFormat?: string; outputFormat?: string; explanation?: string; constraints?: string;
  timeComplexity?: string; spaceComplexity?: string; category?: string; tags?: string[];
  testCases?: { input?: string; expectedOutput?: string; isHidden?: boolean }[];
  bestSolution: unknown;
};

async function main() {
  const problems: Problem[] = JSON.parse(fs.readFileSync(path.join(__dirname, "code-arena-problems.json"), "utf8"));
  console.log(`${APPLY ? "✍️  APPLY" : "🔎 DRY RUN (nothing is written)"} — ${problems.length} problems in the file\n`);

  // Original ids from Code Arena coin rewards (title → id).
  const rewards = await prisma.coinTransaction.findMany({
    where: { reason: { startsWith: CODING_PREFIX } }, select: { reason: true },
  });
  const originalId = new Map<string, string>();
  for (const r of rewards) {
    const p = parseCodingReason(r.reason);
    if (p && p.kind === "arena" && p.problemId && !originalId.has(p.title)) originalId.set(p.title, p.problemId);
  }

  // Course / module / lesson (hidden), reused if they already exist.
  let course = await prisma.course.findFirst({ where: { title: "Coding Practice" } });
  let mod = course ? await prisma.module.findFirst({ where: { courseId: course.id, title: "Practice Problems" } }) : null;
  let lesson = mod ? await prisma.lesson.findFirst({ where: { moduleId: mod.id, title: PRACTICE_LESSON_TITLE } }) : null;
  console.log(`Course "Coding Practice": ${course ? "exists" : "will be created (hidden)"}`);
  console.log(`Module "Practice Problems": ${mod ? "exists" : "will be created"}`);
  console.log(`Lesson "${PRACTICE_LESSON_TITLE}": ${lesson ? "exists" : "will be created"}\n`);

  if (APPLY) {
    if (!course) {
      course = await prisma.course.create({
        data: {
          title: "Coding Practice", subtitle: "Practice coding problems for the Code Editor", category: "Practice",
          instructor: "CodingKida", institute: "CodingKida", totalHours: 0, totalVideos: 0,
          color: "from-purple-500 to-pink-500", icon: "laptop-code", isActive: false,
        },
      });
    }
    if (!mod) mod = await prisma.module.create({ data: { courseId: course.id, title: "Practice Problems", order: 1 } });
    if (!lesson) lesson = await prisma.lesson.create({ data: { moduleId: mod.id, title: PRACTICE_LESSON_TITLE, duration: "0", order: 1 } });
  }

  let created = 0, skipped = 0, keptId = 0;
  for (const p of problems) {
    if (lesson && (await prisma.exercise.findFirst({ where: { lessonId: lesson.id, title: p.title }, select: { id: true } }))) {
      skipped++; console.log(`  ⏭️  ${p.title} — already there`); continue;
    }
    // Reuse the original id only when no other exercise uses it now.
    let id = originalId.get(p.title);
    if (id && (await prisma.exercise.findUnique({ where: { id }, select: { id: true } }))) id = undefined;
    if (id) keptId++;
    const tests = p.testCases || [];
    console.log(`  ${APPLY ? "✅" : "➕"} [${p.order}] ${p.title} (${p.difficulty}) · ${tests.length} tests · ${p.bestSolution ? "best solution" : "no best solution"}${id ? " · original id" : ""}`);
    created++;
    if (!APPLY || !lesson) continue;
    await prisma.exercise.create({
      data: {
        ...(id ? { id } : {}),
        lessonId: lesson.id,
        title: p.title,
        description: p.description,
        difficulty: p.difficulty,
        type: "coding",
        language: p.defaultLanguage || "c",
        starterCode: JSON.stringify(p.starterCode),
        hints: (p.hints || []) as Prisma.InputJsonValue,
        order: p.order,
        bestSolution: p.bestSolution ? (p.bestSolution as Prisma.InputJsonValue) : Prisma.DbNull,
        solution: JSON.stringify({
          inputFormat: p.inputFormat, outputFormat: p.outputFormat, explanation: p.explanation,
          constraints: p.constraints, timeComplexity: p.timeComplexity, spaceComplexity: p.spaceComplexity,
          category: p.category, tags: p.tags, originalId: p.id,
        }),
        testCases: {
          create: tests.map((t, i) => ({
            input: t.input || "", expectedOutput: t.expectedOutput || "", isHidden: !!t.isHidden, order: i + 1,
          })),
        },
      },
    });
  }

  console.log(`\n${APPLY ? "Created" : "Would create"}: ${created} · already there: ${skipped} · with original id: ${keptId}`);
  if (!APPLY) console.log("Nothing was written. Run again with --apply to write.");
}

main().catch((e) => { console.error("❌", e.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
