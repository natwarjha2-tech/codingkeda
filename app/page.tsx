import { Suspense } from "react";
import { Nunito } from "next/font/google";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import BrandText from "@/components/BrandText";
import ScrollToHash from "@/components/ScrollToHash";
import DemoVideo from "@/components/DemoVideo";
import HomeHero from "@/components/home/HomeHero";
import HomeCourses from "@/components/home/HomeCourses";
import LearnLoop from "@/components/home/LearnLoop";
import KidsPricing from "@/components/home/KidsPricing";
import ParentsSection from "@/components/home/ParentsSection";
import HomeFaq from "@/components/home/HomeFaq";
import AppBand from "@/components/home/AppBand";
import LiveAndSchools from "@/components/home/LiveAndSchools";
import { getHomeCourses, getEnrolledStudentCount } from "@/app/services/home.service";
import { getFreeLessons } from "@/app/services/free-learning.service";
import { getPublicLiveClasses } from "@/app/services/live-public.service";
import { getPublicWeekly } from "@/app/services/weekly-public.service";
import { getSocialProof } from "@/app/services/social-proof.service";
import RoleStrip from "@/components/home/RoleStrip";
import PuzzleContestBanner, { PuzzleContestStrip } from "@/components/home/PuzzleContestBanner";
import StudentVoices from "@/components/home/StudentVoices";
import { connection } from "next/server";

// Rounded, friendly font for the kids' home page only (the rest of the site keeps Inter).
const nunito = Nunito({ subsets: ["latin"], weight: ["400", "600", "700", "800", "900"], display: "swap" });

async function HeroWithData() {
  await connection();
  // All cached in memory (1–5 min) and each returns an empty value on error.
  const [courses, freeLessons, live, weekly, proof, students] = await Promise.all([
    getHomeCourses(),
    getFreeLessons(),
    getPublicLiveClasses(),
    getPublicWeekly().catch(() => null),
    getSocialProof(),
    getEnrolledStudentCount(),
  ]);
  const stats = {
    courses: courses.length,
    lessons: courses.reduce((s, c) => s + c.lessonCount, 0),
    freeLessons: freeLessons.length,
    students,
    exercises: courses.reduce((s, c) => s + c.exerciseCount, 0),
    quizzes: courses.reduce((s, c) => s + c.quizCount, 0),
    avgRating: proof.avgRating,
    ratingCount: proof.ratingCount,
  };
  const next = live[0] ? { id: live[0].id, title: live[0].title, scheduledAt: live[0].scheduledAt, status: live[0].status } : null;
  return <HomeHero stats={stats} nextLive={next} weeklyTitle={weekly?.exercise?.title ?? null} />;
}

function CoursesFallback() {
  return (
    <section id="courses" className="px-5 py-16">
      <div className="max-w-7xl mx-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {[0, 1, 2].map((i) => <div key={i} className="h-72 rounded-[28px] bg-[#F3F0FF] animate-pulse" />)}
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <main className={`${nunito.className} ck-site text-[#1E1B4B]`}>
      <Navbar variant="light" />
      <ScrollToHash />

      {/* Puzzle competition strip: first thing visitors see (hides itself a week after the result) */}
      <Suspense fallback={null}>
        <PuzzleContestStrip />
      </Suspense>

      {/* 1st screen: puzzle, class chips, free start, live pills, real numbers */}
      <Suspense fallback={<HomeHero />}>
        <HeroWithData />
      </Suspense>

      {/* Puzzle competition: 1st rank is awarded a laptop (hides itself a week after the result) */}
      <Suspense fallback={null}>
        <PuzzleContestBanner />
      </Suspense>

      {/* Who are you? Kid / parent / school */}
      <RoleStrip />

      {/* Then the most exciting things, in order */}
      <Suspense fallback={<CoursesFallback />}>
        <HomeCourses />
      </Suspense>
      <LiveAndSchools />
      <LearnLoop />
      <DemoVideo />
      {/* Reviews right before the price: proof first, then the plan (like Coursera / Udemy) */}
      <Suspense fallback={null}>
        <StudentVoices />
      </Suspense>
      <KidsPricing />
      <ParentsSection />
      <HomeFaq />
      <AppBand />

      <BrandText />
      <Footer />
    </main>
  );
}
