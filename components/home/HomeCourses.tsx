import Link from "next/link";
import { connection } from "next/server";
import { getHomeCourses } from "@/app/services/home.service";
import CourseCard from "@/components/site/CourseCard";
import SectionHeading from "@/components/site/SectionHeading";

/** Real courses from the database, in bright cards (first 6; the rest are on /courses). */
export default async function HomeCourses() {
  await connection(); // render on each request (not frozen at build time); the data itself is cached for 5 min
  const courses = await getHomeCourses();
  const shown = courses.slice(0, 6);

  return (
    <section id="courses" className="ck-reveal relative px-5 py-16 md:py-24">
      <div className="max-w-7xl mx-auto">
        <SectionHeading
          eyebrow="📚 Courses"
          title={<>Courses kids <span className="ck-gradient-text">actually enjoy</span></>}
          text="Short videos, quizzes after every lesson, coding practice and a certificate when you finish."
          className="mb-12"
        />

        {shown.length === 0 ? (
          <p className="text-center text-[#6B7280]">New courses are coming soon. Download the app to get started!</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {shown.map((c, i) => <CourseCard key={c.id} course={c} index={i} />)}
          </div>
        )}

        {courses.length > 0 && (
          <div className="mt-12 text-center">
            <Link href="/courses" className="ck-btn ck-btn-ghost text-lg">
              See all {courses.length} courses →
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
