import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import KidsPage from "@/components/site/KidsPage";
import CourseIcon from "@/components/site/CourseIcon";
import { getPublicCourse, getHomeCourses } from "@/app/services/home.service";
import CourseCard from "@/components/site/CourseCard";
import { priceFor, singleBase, ownTerms, isLivePlanCourse, LIVE_TERMS, accessLabel, rupees } from "@/app/lib/pricing";
import { SITE_URL } from "@/app/lib/site";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  await connection();
  const { id } = await params;
  const c = await getPublicCourse(id);
  if (!c) return { title: "Course not found | CodingKida" };
  const description = c.subtitle || `${c.title}: video lessons, quizzes and coding exercises for school students.`;
  return {
    title: `${c.title} for kids | CodingKida`,
    description,
    alternates: { canonical: `/courses/${c.id}` },
    openGraph: { title: `${c.title} | CodingKida`, description, url: `${SITE_URL}/courses/${c.id}`, type: "website" },
  };
}

export default async function CoursePage({ params }: Props) {
  await connection();
  const { id } = await params;
  const c = await getPublicCourse(id);
  if (!c) notFound();

  // Same numbers the payment page and the server charge. The main price is this one subject
  // alone; a ZenAlpha subject also shows the price of all 4 together.
  const plan = priceFor(0, ownTerms(c), singleBase(c.inZenAlpha));
  const livePlan = isLivePlanCourse(c.title) ? priceFor(0, null, LIVE_TERMS) : null;
  const bundlePlan = c.inZenAlpha ? priceFor(0, null) : null;
  const accessText = accessLabel(plan.accessDays);

  const freeCount = c.modules.reduce((s, m) => s + m.lessons.filter((l) => l.isFree).length, 0);
  const all = await getHomeCourses();
  const others = [
    ...all.filter((o) => o.id !== c.id && o.category === c.category),
    ...all.filter((o) => o.id !== c.id && o.category !== c.category),
  ].slice(0, 3);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: c.title,
    description: c.subtitle || c.title,
    provider: { "@type": "Organization", name: "CodingKida", sameAs: SITE_URL },
    url: `${SITE_URL}/courses/${c.id}`,
    inLanguage: "en",
    ...(c.rating > 0 && c.studentCount > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: c.rating.toFixed(1), ratingCount: c.studentCount } }
      : {}),
    offers: { "@type": "Offer", price: plan.price, priceCurrency: "INR", category: "Paid" },
  };

  return (
    <KidsPage>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />

      {/* Header */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#EDE9FE] via-[#FFF7E6] to-[#E0F2FE] px-5 py-12 md:py-16">
        <div aria-hidden className="pointer-events-none absolute -top-16 -right-16 w-72 h-72 rounded-full bg-white/50" />
        <div className="relative max-w-6xl mx-auto">
          <nav className="text-sm font-bold text-[#6B7280]">
            <Link href="/" className="hover:text-[#7C3AED]">Home</Link> <span>›</span>{" "}
            <Link href="/courses" className="hover:text-[#7C3AED]">Courses</Link> <span>›</span>{" "}
            <span className="text-[#1E1B4B]">{c.title}</span>
          </nav>
          <div className="mt-6 flex flex-col md:flex-row gap-6 md:items-center">
            <CourseIcon icon={c.icon} color={c.color} size={96} />
            <div>
              {c.category && <span className="text-sm font-black uppercase tracking-wider text-[#7C3AED]">{c.category}</span>}
              <h1 className="text-4xl md:text-5xl font-black leading-tight">{c.title}</h1>
              {c.subtitle && <p className="mt-3 text-lg text-[#4B5563] max-w-3xl">{c.subtitle}</p>}
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3 text-sm font-extrabold">
            {c.lessonCount > 0 && <Chip>🎬 {c.lessonCount} video lessons</Chip>}
            {c.quizCount > 0 && <Chip>🧠 {c.quizCount} quiz questions</Chip>}
            {c.exerciseCount > 0 && <Chip>💻 {c.exerciseCount} coding exercises</Chip>}
            {c.totalHours > 0 && <Chip>⏱ {c.totalHours} hours</Chip>}
            {c.rating > 0 && <Chip>⭐ {c.rating.toFixed(1)} rating</Chip>}
            {c.studentCount > 0 && <Chip>👦 {c.studentCount} students</Chip>}
            {c.hasCert && <Chip>🎓 Certificate</Chip>}
          </div>
        </div>
      </section>

      <section className="px-5 py-12">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Syllabus */}
          <div className="lg:col-span-2">
            <h2 className="text-3xl font-black">What you will learn 🗺️</h2>
            <p className="mt-2 text-[#6B7280]">
              {c.modules.length} module{c.modules.length === 1 ? "" : "s"} · {c.lessonCount} lesson{c.lessonCount === 1 ? "" : "s"}
              {freeCount > 0 && <> · <b className="text-[#15803D]">{freeCount} free to watch</b></>}
            </p>
            <div className="mt-6 space-y-4">
              {c.modules.map((m, i) => (
                <details key={m.id} open={i === 0} className="group rounded-[24px] bg-white border-2 border-[#EDE9FE] px-5 py-4">
                  <summary className="flex cursor-pointer list-none items-center gap-4">
                    <span className="w-10 h-10 shrink-0 rounded-full bg-[#7C3AED] text-white font-black flex items-center justify-center">{i + 1}</span>
                    <span className="flex-1 text-lg font-black">{m.title}</span>
                    <span className="text-sm font-bold text-[#6B7280]">{m.lessons.length} lessons</span>
                    <span className="text-[#7C3AED] transition-transform group-open:rotate-180">▼</span>
                  </summary>
                  <ol className="mt-4 space-y-2">
                    {m.lessons.map((l, j) => (
                      <li key={l.id} className="flex items-center gap-3 rounded-2xl bg-[#FAFAFF] px-4 py-3">
                        <span className="text-sm font-black text-[#9CA3AF] w-6">{j + 1}</span>
                        <span className="flex-1 font-semibold text-[#374151]">{l.title}</span>
                        {l.isFree && <span className="rounded-full bg-[#DCFCE7] px-3 py-0.5 text-xs font-black text-[#15803D]">FREE</span>}
                        {!l.isFree && <span className="text-xs" title="For enrolled students">🔒</span>}
                      </li>
                    ))}
                  </ol>
                </details>
              ))}
              {c.modules.length === 0 && <p className="text-[#6B7280]">Lessons are being added. Check back soon!</p>}

              {/* After the last module: final test + certificate (like the apps) */}
              {(c.finalTest || c.hasCert) && (
                <div className="rounded-[24px] border-2 border-[#FDE68A] bg-gradient-to-br from-[#FFFBEB] to-[#FFF7E6] px-5 py-4">
                  <div className="flex items-center gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#F59E0B] text-lg text-white">🏁</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-lg font-black">Final test{c.hasCert ? " & certificate" : ""}</div>
                      <p className="text-sm font-semibold text-[#6B7280]">After the last module, take the final test to finish the course{c.hasCert ? " and get your certificate" : ""}.</p>
                    </div>
                    <span className="hidden text-xs sm:inline" title="For enrolled students">🔒</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 pl-14 text-xs font-black text-[#92400E]">
                    {c.finalTest && <span className="rounded-full bg-white px-3 py-1">📝 {c.finalTest.questions} questions</span>}
                    {c.finalTest && <span className="rounded-full bg-white px-3 py-1">⏱ {c.finalTest.timeLimitMin} min</span>}
                    {c.finalTest && <span className="rounded-full bg-white px-3 py-1">✅ Pass with {c.finalTest.passPercent}%</span>}
                    {c.hasCert && <span className="rounded-full bg-white px-3 py-1">🎓 Certificate with your name</span>}
                  </div>
                </div>
              )}
            </div>



            <h2 className="mt-12 text-3xl font-black">Every lesson includes</h2>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { e: "🎬", t: "Short video", d: "Clear explanation with examples." },
                { e: "🧠", t: "Quiz", d: "Win Quiz Gold, Silver or Bronze for top scores." },
                { e: "💻", t: "Coding exercise", d: "Your code is checked against test cases." },
                { e: "🤖", t: "AI helper", d: "Ask Codo when you are stuck." },
              ].map((f) => (
                <div key={f.t} className="rounded-[20px] bg-white border-2 border-[#EDE9FE] p-5 flex gap-4">
                  <span className="text-3xl">{f.e}</span>
                  <div><h3 className="font-black">{f.t}</h3><p className="text-[#6B7280]">{f.d}</p></div>
                </div>
              ))}
            </div>
          </div>

          {/* Buy box */}
          <aside className="lg:sticky lg:top-24 self-start rounded-[28px] bg-white border-2 border-[#E5E7EB] border-b-[10px] p-6">
            {c.inZenAlpha && (
              <span className="inline-block rounded-full bg-[#FFD84D] px-3 py-1 text-xs font-black text-[#7C2D12]">✨ Part of the ZenAlpha plan</span>
            )}
            <div className="mt-3 flex items-end gap-3 flex-wrap">
              <span className="text-4xl font-black">{rupees(plan.price)}</span>
              {plan.listPrice > plan.price && (
                <span className="pb-1 text-lg font-bold line-through text-[#9CA3AF]">{rupees(plan.listPrice)}</span>
              )}
              {plan.offPercent > 0 && (
                <span className="mb-1 rounded-full bg-[#22C55E] px-3 py-1 text-xs font-black text-white">{plan.offPercent}% OFF</span>
              )}
            </div>
            <p className="mt-1 text-sm font-bold text-[#6B7280]">
              {accessText} of full access to this subject
            </p>
            {livePlan && (
              <a
                href={`/payment?courseId=${encodeURIComponent(c.id)}&plan=live`}
                className="mt-2 block rounded-xl bg-[#FFE4E6] px-3 py-2 text-sm font-bold text-[#9F1239]"
              >
                🔴 Live classes with a teacher + these lessons: {rupees(livePlan.price)}{" "}
                <span className="line-through opacity-70">{rupees(livePlan.listPrice)}</span> for {accessLabel(livePlan.accessDays)} →
              </a>
            )}
            {bundlePlan && (
              <p className="mt-2 rounded-xl bg-[#FEF9C3] px-3 py-2 text-sm font-bold text-[#7C2D12]">
                Or get all 4 ZenAlpha subjects for {rupees(bundlePlan.price)}{" "}
                <span className="line-through opacity-70">{rupees(bundlePlan.listPrice)}</span>
              </p>
            )}
            <a
              href={`/payment?courseId=${encodeURIComponent(c.id)}`}
              className="mt-6 block text-center rounded-2xl bg-[#7C3AED] px-6 py-4 text-lg font-black text-white border-b-[6px] border-[#5B21B6] hover:brightness-110 active:translate-y-0.5 transition-all"
            >
              Enroll now →
            </a>
            <Link
              href={`/free-learning?course=${encodeURIComponent(c.id)}`}
              className="mt-3 block text-center rounded-2xl bg-[#22C55E] px-6 py-3 font-black text-white border-b-[5px] border-[#15803D] hover:brightness-110"
            >
              🎈 Try free{freeCount > 0 ? ` · ${freeCount} free lesson${freeCount === 1 ? "" : "s"}` : ""}
            </Link>
            <Link
              href="/download"
              className="mt-3 block text-center rounded-2xl bg-white px-6 py-3 font-black text-[#6D28D9] border-2 border-[#DDD6FE] hover:bg-[#FAF5FF]"
            >
              ⬇ Get the app
            </Link>
            <ul className="mt-6 space-y-2 text-sm font-semibold text-[#374151]">
              <li>✅ Learn on phone or computer</li>
              <li>✅ Download videos and learn offline</li>
              {c.hasCert && <li>✅ Certificate when you finish</li>}
              <li>✅ Coins, medals, XP and leaderboards</li>
            </ul>
            {(c.instructor || c.institute) && (
              <p className="mt-6 border-t border-[#F3F4F6] pt-4 text-sm text-[#6B7280]">
                Taught by <b className="text-[#1E1B4B]">{c.instructor || "CodingKida Team"}</b>{c.institute ? `, ${c.institute}` : ""}
              </p>
            )}
          </aside>
        </div>
      </section>

      {/* Learn anywhere: the same course on the website, phone and computer */}
      <section className="px-5 pb-12">
        <div className="max-w-6xl mx-auto">
          <h2 className="text-3xl font-black">Learn anywhere 🌐📱💻</h2>
          <p className="mt-2 text-lg text-[#6B7280]">One account, the same course everywhere. Your progress, coins and medals follow you.</p>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { e: "🌐", t: "Website", d: "My Classroom in any browser", edge: "border-[#BBF7D0]", ink: "text-[#15803D]" },
              { e: "📱", t: "Phone app", d: "Android app for learning on the go", edge: "border-[#DDD6FE]", ink: "text-[#6D28D9]" },
              { e: "💻", t: "Computer app", d: "Windows app for the home or school lab", edge: "border-[#BAE6FD]", ink: "text-[#0369A1]" },
            ].map((p) => (
              <div key={p.t} className={`rounded-[24px] bg-white border-2 ${p.edge} p-6`}>
                <h3 className={`text-xl font-black ${p.ink}`}>{p.e} {p.t}</h3>
                <p className="text-sm font-bold text-[#6B7280]">{p.d}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 rounded-[24px] bg-white border-2 border-[#EDE9FE] p-6">
            <h3 className="text-lg font-black">✨ On all three you get</h3>
            <ul className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[#374151] font-semibold">
              <li>✅ Every lesson video and the PPT notes</li>
              <li>✅ Quizzes, coding exercises and medals</li>
              <li>✅ Live classes and Codo, the AI helper</li>
              <li>✅ Final test and certificate</li>
              <li>✅ Offline downloads to watch without internet</li>
              <li>✅ Progress, coins and XP that stay in sync</li>
            </ul>
          </div>

          <h2 className="mt-12 text-3xl font-black">Questions about this course</h2>
          <div className="mt-6 space-y-3">
            {[
              { q: "Do I need to know coding already?", a: "No. Lessons start from the basics and get harder step by step." },
              { q: "How long do I get access?", a: `${accessText} of full access from the day you pay.${c.inZenAlpha ? " The ZenAlpha plan also unlocks the other ZenAlpha subjects." : ""}` },
              { q: "Can I try it first?", a: freeCount > 0 ? `Yes. ${freeCount} lesson${freeCount === 1 ? " is" : "s are"} free to watch on the website.` : "Yes. Try our free tutorials and the code playground." },
              { q: "Is there a certificate?", a: c.hasCert ? "Yes, when you finish the course." : "This course does not include a certificate." },
            ].map((f) => (
              <details key={f.q} className="group rounded-[20px] border-2 border-[#EDE9FE] bg-white px-6 py-4 open:bg-[#F5F3FF]">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-black">
                  {f.q}
                  <span className="w-8 h-8 shrink-0 rounded-full bg-[#7C3AED] text-white flex items-center justify-center transition-transform group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-[#4B5563]">{f.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {others.length > 0 && (
        <section className="px-5 pb-16">
          <div className="max-w-6xl mx-auto">
            <div className="flex items-end justify-between gap-4">
              <h2 className="text-3xl font-black">Other courses you may like</h2>
              <Link href="/courses" className="font-black text-[#7C3AED]">All courses →</Link>
            </div>
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {others.map((o, i) => <CourseCard key={o.id} course={o} index={i + 1} />)}
            </div>
          </div>
        </section>
      )}
    </KidsPage>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-white px-4 py-2 text-[#374151] border-2 border-white shadow-sm">{children}</span>;
}
