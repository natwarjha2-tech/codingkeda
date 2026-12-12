"use client";
import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { accessLabel, priceFor, rupees, LIVE_TERMS, type CourseTerms } from "@/app/lib/pricing";

/* ─── Schedule data ────────────────────────────────────────────────────
   Classes start on Monday 1 March 2027, 6 to 7 PM IST, teacher Priya Som.
   C runs Mon / Wed / Fri, DSA runs Tue / Thu / Sat, one lesson per class.
   Dates are worked out from the start date and the weekdays, so the public
   timetable always matches the plan. The real classes you schedule in the
   admin panel are what students see in My Classroom. */

const DAY_MS = 86_400_000;
const START = new Date(Date.UTC(2027, 2, 1)); // Mon 1 March 2027

type Mod = { name: string; lessons: string[]; project?: boolean };

const C_MODULES: Mod[] = [
  { name: "Introduction to Programming & C", lessons: ["What is Programming?", "Setting Up the C Environment", "Comments and Header Files"] },
  { name: "Variables, Data Types & Input/Output", lessons: ["Variables and Constants", "Data Types in C", "Input and Output (printf, scanf)"] },
  { name: "Operators & Expressions", lessons: ["Arithmetic and Assignment Operators", "Relational and Logical Operators", "Expression Evaluation and Type Conversion"] },
  { name: "Decision Making", lessons: ["if and if-else Statements", "Nested if and else-if Ladder", "switch Statement and Menu Programs"] },
  { name: "Loops", lessons: ["while Loop", "for Loop", "do-while Loop", "Patterns, Tables and Number Series"] },
  { name: "Functions", lessons: ["Introduction to Functions", "Parameters, Arguments and Return Values", "Local and Global Variables, Scope", "Types of Functions and Modular Programming"] },
  { name: "Recursion", lessons: ["What is Recursion?", "Recursive Functions and the Call Stack", "Factorial and Fibonacci using Recursion", "Recursion vs Iteration"] },
  { name: "Arrays, Pointers & Strings", lessons: ["Arrays (1D and Multi-dimensional)", "Pointers and Memory Addresses", "Strings and String Functions", "Arrays and Pointers, String Programs"] },
  { name: "Dynamic Memory Allocation", lessons: ["Stack, Heap and Memory Layout", "malloc() and calloc()", "realloc() and free()", "Memory Leaks and Dangling Pointers", "Dynamic Arrays and Programs"] },
  { name: "Structures & Unions", lessons: ["Defining and Using Structures", "Arrays of Structures and Nested Structures", "Structure Pointers and Functions", "Unions and Memory Sharing", "Structure vs Union, Real-World Uses"] },
  { name: "Mini Projects", project: true, lessons: ["Project 1: Student Management System", "Project 2: Library Management System"] },
];

const DSA_MODULES: Mod[] = [
  { name: "Introduction to Data Structures & Algorithms", lessons: ["What is DSA?", "Why Do We Need DSA?", "How Computers Think", "Human Robot Activity: Everyday Algorithms"] },
  { name: "Flowcharts, Variables & Basic Logic", lessons: ["Introduction to Flowcharts", "Variables", "Basic Programming Logic", "Tracing Logic (Dry Run)"] },
  { name: "Pattern Building", lessons: ["Introduction to Patterns", "Star Patterns", "Number Patterns", "Pattern Challenges"] },
  { name: "Introduction to Lists & Arrays", lessons: ["Lists and Arrays", "Array Basics", "Array Operations", "Array Applications"] },
  { name: "Introduction to Searching & Sorting", lessons: ["Why Searching and Sorting?", "Searching Intuition", "Sorting Intuition", "Real-life Applications"] },
  { name: "Arrays & Strings", lessons: ["Arrays Revisited (1D and 2D)", "Strings", "Array Operations", "Matrix, Palindrome and Word Counter"] },
  { name: "Complexity Basics", lessons: ["Why Complexity Matters", "Time Complexity", "Space Complexity", "Introduction to Big-O"] },
  { name: "Sorting Algorithms", lessons: ["Introduction to Sorting", "Bubble Sort", "Selection Sort", "Insertion Sort and Comparison"] },
  { name: "Searching Algorithms", lessons: ["Introduction to Searching", "Linear Search", "Binary Search", "Recursive Binary Search"] },
  { name: "Stacks & Queues", lessons: ["Introduction to Stacks and Queues", "Stack", "Queue", "Applications"] },
  { name: "Linked Lists", lessons: ["Introduction to Linked Lists", "Nodes and Pointers", "Linked List Operations", "Deletion and Applications"] },
  { name: "Recursion", lessons: ["Introduction to Recursion", "Recursive Problems", "Fibonacci", "Call Stack"] },
  { name: "Trees", lessons: ["Introduction to Trees", "Binary Trees", "Binary Search Tree (BST)", "Tree Traversals"] },
  { name: "Hashing", lessons: ["Introduction to Hashing", "Hash Tables", "Hash Operations", "Collision Handling and Applications"] },
  { name: "Graphs", lessons: ["Introduction to Graphs", "Graph Representation", "Graph Traversal (BFS and DFS)", "Applications"] },
];

/** The next `count` dates on the given weekdays (0 = Sunday), starting on START. */
function classDates(weekdays: number[], count: number): Date[] {
  const out: Date[] = [];
  const d = new Date(START.getTime());
  while (out.length < count) {
    if (weekdays.includes(d.getUTCDay())) out.push(new Date(d.getTime()));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function buildSchedule(mods: Mod[], weekdays: number[]) {
  const total = mods.reduce((s, m) => s + m.lessons.length, 0);
  const projects = mods.filter((m) => m.project).reduce((s, m) => s + m.lessons.length, 0);
  const dates = classDates(weekdays, total);
  let k = 0;
  let moduleNo = 0;
  const modules = mods.map((m) => {
    if (!m.project) moduleNo += 1;
    const classes = m.lessons.map((title) => {
      const entry = { no: k + 1, date: dates[k], title };
      k += 1;
      return entry;
    });
    return { label: m.project ? m.name : `Module ${moduleNo}: ${m.name}`, classes };
  });
  return {
    modules,
    total,
    projects,
    lessons: total - projects,
    moduleCount: mods.filter((m) => !m.project).length,
    weeks: Math.ceil(total / weekdays.length),
    first: dates[0],
    last: dates[total - 1],
  };
}

const fmtDay = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const fmtFull = (d: Date) => d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

const C_SCHEDULE = buildSchedule(C_MODULES, [1, 3, 5]);
const DSA_SCHEDULE = buildSchedule(DSA_MODULES, [2, 4, 6]);

const COURSES = [
  {
    id: "c" as const,
    title: "C Programming",
    tagline: "Learn the language that powers computers, step by step from scratch",
    banner: "/desk/c-banner.jpeg",
    logo: "/desk/c-logo.png",
    color: "#2563EB",
    bg: "from-[#EFF6FF] to-[#DBEAFE]",
    days: "Mon · Wed · Fri",
    schedule: C_SCHEDULE,
    highlights: [
      "Variables, data types, decisions and loops",
      "Functions and recursion",
      "Arrays, pointers and strings",
      "Dynamic memory, structures and unions",
      "2 mini projects",
    ],
  },
  {
    id: "dsa" as const,
    title: "DSA",
    tagline: "Think like a problem solver and code like an engineer",
    banner: "/desk/dsa-banner.svg",
    logo: "/desk/dsa-logo.svg",
    color: "#7C3AED",
    bg: "from-[#F5F3FF] to-[#EDE9FE]",
    days: "Tue · Thu · Sat",
    schedule: DSA_SCHEDULE,
    highlights: [
      "Logic building, patterns and flowcharts",
      "Arrays, strings, searching and sorting",
      "Time and space complexity (Big-O)",
      "Stacks, queues and linked lists",
      "Recursion, trees, hashing and graphs",
    ],
  },
];

type CourseDef = (typeof COURSES)[number];
/** A live course found in the database: its id (for the payment page) and its own price terms. */
export type LiveCourseInfo = { id: string; terms: CourseTerms | null };
export type LiveCourses = { c?: LiveCourseInfo; dsa?: LiveCourseInfo };

const TIME = "6:00 PM – 7:00 PM IST";
const TEACHER = "Priya Som";

/* ─── Free demo class ─────────────────────────────────────────────── */

const DEMO = {
  day: "Every Sunday from 3rd January",
  short: "Every Sunday from 3rd Jan",
  description:
    "A free 1-hour live class with Priya Som. See how a CodingKida live class works, find out what you will learn in C and DSA, ask your questions and pick the right course. All students who book a seat join the same class. No payment needed.",
};

type FormState = "idle" | "loading" | "success" | "error";

function DemoModal({ onClose }: { onClose: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", phone: "", subject: "", website: "" });
  const [state, setState] = useState<FormState>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("loading");
    setErrorMsg("");
    try {
      const res = await fetch("/api/live-class-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrorMsg(data.message || "Something went wrong. Please try again.");
        setState("error");
        return;
      }
      setState("success");
    } catch {
      setErrorMsg("Could not connect. Please check your internet and try again.");
      setState("error");
    }
  };

  const field = "w-full rounded-2xl border-2 border-[#E5E7EB] px-4 py-2.5 text-sm outline-none focus:border-[#6D28D9]";

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-[28px] bg-white p-7 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        {state === "success" ? (
          <div className="py-4 text-center">
            <div className="text-6xl">🎉</div>
            <h3 className="mt-3 text-2xl font-black">Your free seat is booked!</h3>
            <p className="mt-2 text-[#6B7280]">
              We will email the joining details to <b>{form.email}</b> before the class.
            </p>
            <p className="mt-1 text-sm text-[#9CA3AF]">{DEMO.short} · {TIME}</p>
            <button onClick={onClose} className="mt-6 w-full rounded-2xl border-b-[4px] border-[#4C1D95] bg-[#6D28D9] py-3 font-black text-white">
              Done ✓
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-xl font-black">Book your free seat</h3>
                <p className="mt-0.5 text-sm text-[#6B7280]">📅 {DEMO.short} · {TIME}</p>
              </div>
              <button onClick={onClose} className="text-xl font-bold leading-none text-[#9CA3AF] hover:text-[#374151]" aria-label="Close">×</button>
            </div>

            <form onSubmit={submit} className="mt-5 flex flex-col gap-3">
              {/* Honeypot: real people never fill this hidden field. */}
              <input name="website" value={form.website} onChange={set("website")} type="text" className="hidden" tabIndex={-1} autoComplete="off" />

              <div>
                <label className="mb-1 block text-sm font-bold text-[#374151]">Your name *</label>
                <input value={form.name} onChange={set("name")} required placeholder="e.g. Riya Sharma" className={field} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-[#374151]">Email address *</label>
                <input value={form.email} onChange={set("email")} required type="email" placeholder="you@email.com" className={field} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-[#374151]">Phone number</label>
                <input value={form.phone} onChange={set("phone")} type="tel" placeholder="+91 98765 43210" className={field} />
              </div>
              <div>
                <label className="mb-1 block text-sm font-bold text-[#374151]">Which course interests you?</label>
                <select value={form.subject} onChange={set("subject")} className={`${field} bg-white`}>
                  <option value="">Not sure yet</option>
                  <option value="C">C Programming</option>
                  <option value="DSA">DSA</option>
                  <option value="Both">Both</option>
                </select>
              </div>

              {state === "error" && (
                <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-600">{errorMsg}</p>
              )}

              <button type="submit" disabled={state === "loading"}
                className="mt-1 w-full rounded-2xl border-b-[4px] border-[#4C1D95] bg-[#6D28D9] py-3 font-black text-white disabled:cursor-not-allowed disabled:opacity-60">
                {state === "loading" ? "Booking…" : "Book free seat →"}
              </button>
              <p className="text-center text-xs text-[#9CA3AF]">Free · No payment · Joining details sent by email</p>
            </form>
          </>
        )}
      </div>
    </div>
  );
}

/* ─── Course card ─────────────────────────────────────────────────── */

function CourseCard({ course, info, onDemo }: { course: CourseDef; info?: LiveCourseInfo; onDemo: () => void }) {
  const s = course.schedule;
  // Same numbers the payment page and the server use for this course.
  // The live plan: live classes + recorded lessons (₹999 for 1 year), same as the server charges.
  const p = priceFor(0, null, LIVE_TERMS);
  // A logged-in student goes straight to the payment page. Anyone else is sent to
  // log in or sign up by that page and brought back to it (same as every other course).
  const enrolHref = info ? `/payment?courseId=${encodeURIComponent(info.id)}&plan=live` : "/courses";

  return (
    <div className={`overflow-hidden rounded-[28px] border-2 border-white bg-gradient-to-br ${course.bg} shadow-lg`}>
      <div className="relative h-40 w-full overflow-hidden">
        <Image src={course.banner} alt={course.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 50vw" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
        <div className="absolute bottom-3 left-4 flex items-center gap-2">
          <Image src={course.logo} alt="" width={32} height={32} className="rounded-lg" />
          <span className="text-lg font-black text-white drop-shadow">{course.title}</span>
        </div>
      </div>

      <div className="p-6">
        <p className="font-semibold text-[#374151]">{course.tagline}</p>

        <div className="mt-4 space-y-2 rounded-2xl border border-white bg-white/70 p-4 text-sm text-[#374151]">
          <div className="flex items-center gap-2"><span>📅</span><b>{course.days}</b></div>
          <div className="flex items-center gap-2"><span>🕕</span>{TIME}</div>
          <div className="flex items-center gap-2"><span>🧑‍🏫</span>{TEACHER}</div>
          <div className="flex items-center gap-2"><span>🚀</span>Starts {fmtFull(s.first)}</div>
          <div className="flex items-center gap-2"><span>🏁</span>Last class {fmtFull(s.last)} · about {s.weeks} weeks</div>
        </div>

        <ul className="mt-4 space-y-1.5">
          {course.highlights.map((h) => (
            <li key={h} className="flex items-start gap-2 text-sm text-[#374151]">
              <span className="mt-0.5 font-black text-green-500">✓</span><span>{h}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 flex flex-wrap gap-2 text-xs text-[#6B7280]">
          <span className="rounded-full bg-white/80 px-3 py-1 font-semibold">{s.moduleCount} modules</span>
          <span className="rounded-full bg-white/80 px-3 py-1 font-semibold">{s.lessons} lessons</span>
          {s.projects > 0 && <span className="rounded-full bg-white/80 px-3 py-1 font-semibold">{s.projects} projects</span>}
          <span className="rounded-full bg-white/80 px-3 py-1 font-semibold">{s.total} live classes</span>
        </div>

        <div className="mt-5">
          <span className="text-2xl font-black" style={{ color: course.color }}>{rupees(p.price)}</span>
          {p.listPrice > p.price && <span className="ml-2 text-sm text-[#9CA3AF] line-through">{rupees(p.listPrice)}</span>}
          {p.offPercent > 0 && <span className="ml-2 rounded-full bg-green-100 px-2 py-0.5 text-xs font-bold text-green-700">{p.offPercent}% off</span>}
          <p className="mt-1 text-xs text-[#6B7280]">{accessLabel(p.accessDays)} access · live classes, recordings, quizzes and certificate</p>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          <Link href={enrolHref}
            className="block w-full rounded-2xl border-b-[4px] py-3 text-center font-black text-white transition hover:opacity-90"
            style={{ backgroundColor: course.color, borderColor: `${course.color}cc` }}>
            Enrol now →
          </Link>
          <button onClick={onDemo}
            className="w-full rounded-2xl border-2 border-dashed py-2.5 text-center text-sm font-bold text-[#6B7280] transition hover:border-[#6D28D9] hover:text-[#6D28D9]">
            Not sure? Book a free demo class
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Public timetable (shown before enrolling) ───────────────────── */

function Timetable() {
  const [which, setWhich] = useState<"c" | "dsa">("c");
  const course = COURSES.find((c) => c.id === which)!;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-black md:text-3xl">Full class schedule</h2>
          <p className="mt-1 text-sm text-[#6B7280]">
            Every class, every lesson. {TIME}. Dates can move on public holidays and any change is announced in the app.
          </p>
        </div>
        <div className="flex gap-2 rounded-2xl bg-white p-1.5 shadow-sm">
          {COURSES.map((c) => (
            <button key={c.id} onClick={() => setWhich(c.id)}
              className={`rounded-xl px-4 py-2 text-sm font-black transition ${which === c.id ? "text-white" : "text-[#6B7280] hover:text-[#111827]"}`}
              style={which === c.id ? { backgroundColor: c.color } : undefined}>
              {c.title}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-5 space-y-2">
        {course.schedule.modules.map((m, i) => (
          <details key={m.label} open={i === 0} className="group rounded-2xl border-2 border-[#E5E7EB] bg-white open:border-[#C4B5FD]">
            <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-2 px-5 py-3.5">
              <span className="font-black text-[#111827]">{m.label}</span>
              <span className="text-xs font-semibold text-[#6B7280]">
                {m.classes.length} classes · {fmtDay(m.classes[0].date)} to {fmtDay(m.classes[m.classes.length - 1].date)}
              </span>
            </summary>
            <ul className="divide-y divide-[#F3F4F6] border-t border-[#F3F4F6]">
              {m.classes.map((c) => (
                <li key={c.no} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-2.5 text-sm">
                  <span className="w-20 shrink-0 font-black" style={{ color: course.color }}>Class {c.no}</span>
                  <span className="w-28 shrink-0 text-[#6B7280]">{fmtDay(c.date)}</span>
                  <span className="min-w-0 flex-1 font-semibold text-[#374151]">{c.title}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>

      <div className="mt-5 rounded-2xl border-2 border-[#DDD6FE] bg-[#F5F3FF] p-4 text-sm text-[#4C1D95]">
        <b>After you enrol:</b> your classes appear in <b>My Classroom → Live Classes</b> on the website, desktop app and mobile app,
        with a Join button when the teacher goes live.
      </div>
    </div>
  );
}

/* ─── Free demo banner ────────────────────────────────────────────── */

function DemoBanner({ onRegister }: { onRegister: () => void }) {
  return (
    <div className="flex flex-col items-center gap-6 rounded-[28px] border-2 border-[#FED7AA] bg-gradient-to-r from-[#FFF7ED] to-[#FFFBF5] p-6 md:flex-row md:p-8">
      <div className="shrink-0 text-6xl md:text-7xl">🎓</div>
      <div className="flex-1 text-center md:text-left">
        <span className="mb-2 inline-block rounded-full bg-orange-100 px-3 py-1 text-xs font-black text-orange-600">
          FREE LIVE DEMO CLASS · {DEMO.short.toUpperCase()}
        </span>
        <h2 className="text-2xl font-black md:text-3xl">Try a live class for free</h2>
        <p className="mt-1 text-[#6B7280]">{TIME} · with {TEACHER}</p>
        <p className="mt-2 max-w-xl text-sm text-[#374151]">{DEMO.description}</p>
      </div>
      <button onClick={onRegister}
        className="shrink-0 whitespace-nowrap rounded-2xl border-b-[5px] border-[#C2410C] bg-[#EA580C] px-7 py-3.5 font-black text-white transition hover:opacity-90">
        Book free seat →
      </button>
    </div>
  );
}

const FAQS = [
  { q: "Do I need any coding experience?", a: "No. Both courses start from the very beginning. The free demo class will help you decide where to start." },
  { q: "What do I need to join a class?", a: "A laptop, desktop or mobile phone with a stable internet connection. Join from the CodingKida desktop app, the mobile app or the website. A laptop or desktop shows the teacher's screen best." },
  { q: "What if I miss a class?", a: "Class recordings are available in My Classroom under Live Classes → Recordings, so you can catch up." },
  { q: "Is the demo class really free?", a: "Yes. No payment and no card. Book a seat and join on Sunday." },
  { q: "Can I take both C and DSA?", a: "Yes. They run on different days, so there is no clash." },
  { q: "How do I pay?", a: "Click Enrol now. If you are not logged in you will be asked to log in or sign up first, and then you pay securely on the same page we use for every CodingKida course." },
];

export default function LiveClassesClient({ courses }: { courses: LiveCourses }) {
  const [modalOpen, setModalOpen] = useState(false);

  // "₹999" when both courses cost the same, otherwise "from ₹X".
  const prices = COURSES.map((c) => priceFor(0, null, LIVE_TERMS).price);
  const priceText = prices.every((x) => x === prices[0]) ? rupees(prices[0]) : `from ${rupees(Math.min(...prices))}`;

  return (
    <section className="px-5 py-12">
      <div className="mx-auto max-w-6xl space-y-12">
        <DemoBanner onRegister={() => setModalOpen(true)} />

        <div>
          <h2 className="mb-6 text-2xl font-black md:text-3xl">Choose your course</h2>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {COURSES.map((c) => (
              <CourseCard key={c.id} course={c} info={courses[c.id]} onDemo={() => setModalOpen(true)} />
            ))}
          </div>
        </div>

        <Timetable />

        <div>
          <h2 className="mb-6 text-2xl font-black md:text-3xl">How it works</h2>
          <ol className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4">
            {[
              { e: "🎓", t: "Book a free seat", d: "Join the free live demo class on Sunday and meet the teacher." },
              { e: "💳", t: "Enrol", d: `Pick C, DSA or both and pay ${priceText} per course on the payment page.` },
              { e: "📅", t: "See your schedule", d: "All your classes appear in My Classroom → Live Classes." },
              { e: "🏆", t: "Learn and earn a certificate", d: "Attend 3 live classes a week, finish the course and get your certificate." },
            ].map((s, i) => (
              <li key={s.t} className="rounded-[24px] border-2 border-[#FED7AA] bg-white p-5">
                <span className="text-sm font-black text-[#C2410C]">Step {i + 1}</span>
                <div className="mt-1 text-3xl">{s.e}</div>
                <h3 className="mt-2 font-black">{s.t}</h3>
                <p className="text-sm text-[#6B7280]">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>

        <div>
          <h2 className="mb-6 text-2xl font-black md:text-3xl">Common questions</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {FAQS.map((f) => (
              <div key={f.q} className="rounded-[20px] border-2 border-[#E5E7EB] bg-white p-5">
                <p className="font-black text-[#111827]">{f.q}</p>
                <p className="mt-1.5 text-sm text-[#6B7280]">{f.a}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-[28px] bg-gradient-to-r from-[#6D28D9] to-[#4C1D95] p-8 text-center text-white md:p-10">
          <h2 className="text-2xl font-black md:text-3xl">Not sure yet? Try a class for free.</h2>
          <p className="mt-2 text-sm text-purple-200">{DEMO.day} · {TIME} · Free · No commitment</p>
          <button onClick={() => setModalOpen(true)}
            className="mt-6 inline-block rounded-2xl border-b-[5px] border-[#DDD6FE] bg-white px-8 py-3.5 font-black text-[#6D28D9] transition hover:opacity-90">
            Book free seat →
          </button>
        </div>
      </div>

      {modalOpen && <DemoModal onClose={() => setModalOpen(false)} />}
    </section>
  );
}
