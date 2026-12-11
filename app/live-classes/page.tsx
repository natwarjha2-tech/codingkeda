import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import KidsPage, { PageHeader } from "@/components/site/KidsPage";
import { prisma } from "@/app/lib/prisma";
import LiveClassesClient, { type LiveCourses } from "./LiveClassesClient";
import LiveClassCard from "@/components/site/LiveClassCard";
import { getPublicLiveClasses } from "@/app/services/live-public.service";

export const metadata: Metadata = {
  title: "Live C Programming and DSA classes with a real teacher | CodingKida",
  description:
    "Join live C Programming and DSA classes with Priya Som, 3 classes a week, 6 to 7 PM IST, starting 1 March 2027. Book a free live demo class every Sunday.",
  alternates: { canonical: "/live-classes" },
};

// Course titles as they appear in the admin panel (case does not matter).
const C_TITLES = ["c", "c programming", "c language"];
const DSA_TITLES = ["dsa", "data structures and algorithms", "data structures & algorithms"];

/**
 * Finds the C and DSA courses so "Enrol now" can open their payment page, and reads
 * each course's own price terms so this page shows exactly what the checkout charges.
 */
async function findCourses(): Promise<LiveCourses> {
  try {
    const rows = await prisma.course.findMany({
      where: { isActive: true },
      select: { id: true, title: true, inZenAlpha: true, salePrice: true, listPrice: true, accessDays: true },
    });
    const find = (names: string[]) => {
      const c = rows.find((r) => names.includes(r.title.trim().toLowerCase()));
      if (!c) return undefined;
      // A ZenAlpha course is always sold at the standard plan, whatever its own terms say.
      return { id: c.id, terms: c.inZenAlpha ? null : { salePrice: c.salePrice, listPrice: c.listPrice, accessDays: c.accessDays } };
    };
    return { c: find(C_TITLES), dsa: find(DSA_TITLES) };
  } catch {
    return {}; // the page still works; "Enrol now" then opens the course list
  }
}

export default async function LiveClassesPage() {
  await connection();
  const [courses, classes] = await Promise.all([findCourses(), getPublicLiveClasses().catch(() => [])]);
  return (
    <KidsPage>
      <PageHeader
        badge="🔴 Live with a real teacher"
        title={<>Live <span className="text-[#EF4444]">classes</span></>}
        text="Learn C Programming and DSA live with Priya Som. 3 classes a week, 1 hour each, starting 1 March 2027."
        tint="from-[#FFE4E6] via-[#FFFBF5] to-[#FFEDD5]"
      />
      {/* The real classes scheduled in the admin panel (live now + upcoming), as before. */}
      <section className="px-5 py-12">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-2xl md:text-3xl font-black">Live now and coming up</h2>
          {classes.length > 0 ? (
            <div className="mt-5 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {classes.map((c) => <LiveClassCard key={c.id} c={c} />)}
            </div>
          ) : (
            <div className="mt-5 rounded-[28px] bg-white border-2 border-dashed border-[#FDBA74] p-10 text-center">
              <div className="text-6xl">📅</div>
              <h3 className="mt-3 text-2xl font-black">No classes scheduled right now</h3>
              <p className="mt-1 text-[#6B7280]">New classes are added every week. Students see them in the app as soon as they are scheduled.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <Link href="/free-learning" className="rounded-2xl bg-[#22C55E] px-6 py-3 font-black text-white border-b-[5px] border-[#15803D]">Learn free meanwhile</Link>
                <Link href="/download" className="rounded-2xl bg-white px-6 py-3 font-black text-[#6D28D9] border-2 border-[#DDD6FE]">Get the app</Link>
              </div>
            </div>
          )}

          <h2 className="mt-14 text-3xl font-black">How it works</h2>
          <ol className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              { e: "🔎", t: "Pick a class", d: "Choose a class from the list." },
              { e: "🔐", t: "Log in", d: "Use your CodingKida account." },
              { e: "🎟️", t: "Check access", d: "Classes are open to students of that course." },
              { e: "🎥", t: "Join", d: "Join from the CodingKida app when the teacher goes live." },
            ].map((s, i) => (
              <li key={s.t} className="rounded-[24px] bg-white border-2 border-[#FED7AA] p-5">
                <span className="text-sm font-black text-[#C2410C]">Step {i + 1}</span>
                <div className="mt-1 text-3xl">{s.e}</div>
                <h3 className="mt-2 font-black">{s.t}</h3>
                <p className="text-[#6B7280]">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>
      <LiveClassesClient courses={courses} />
    </KidsPage>
  );
}
