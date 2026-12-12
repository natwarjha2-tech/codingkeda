import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { sendEmail } from "@/app/lib/mail";
import { SITE_URL } from "@/app/lib/site";
import { parseSurveyInput } from "@/app/lib/survey/validate";
import { recommend } from "@/app/lib/survey/recommend";
import { buildRecommendationEmail } from "@/app/lib/survey/email";
import { COURSE_KEY_LABELS, ZENALPHA_CARD } from "@/app/lib/survey/questions";
import { SURVEY_VERSION, type Recommendation, type ResolvedCourse, type SurveyResult } from "@/app/lib/survey/types";
import { resolveCourses } from "@/app/services/survey-catalog.service";

const MAX_BODY_BYTES = 4096;

/** The old response shape, so an old browser tab or the desktop SurveyAPI keeps working. */
function legacyShape(rec: Recommendation, courses: ResolvedCourse[]) {
  if (rec.kind === "package") {
    return {
      id: ZENALPHA_CARD.id,
      name: ZENALPHA_CARD.name,
      tag: ZENALPHA_CARD.tag,
      description: ZENALPHA_CARD.desc,
      features: [...ZENALPHA_CARD.subjects],
      level: "beginner",
    };
  }
  const first = rec.primary[0];
  const course = courses.find((c) => c.key === first);
  return {
    id: "courses",
    name: course?.title ?? COURSE_KEY_LABELS[first].title,
    tag: "Recommended course",
    description: course?.subtitle || COURSE_KEY_LABELS[first].desc,
    features: rec.primary.map((k) => courses.find((c) => c.key === k)?.title ?? COURSE_KEY_LABELS[k].title),
    level: rec.reason === "confident_coder" || rec.reason === "knows_basics" ? "advanced" : "beginner",
  };
}

export async function POST(req: NextRequest) {
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) {
      return NextResponse.json({ success: false, message: "Request too large." }, { status: 400 });
    }
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return NextResponse.json({ success: false, message: "Invalid request." }, { status: 400 });
    }

    const parsed = parseSurveyInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ success: false, message: parsed.message }, { status: 400 });
    }
    const a = parsed.value;
    const rec = recommend(a);
    const courses = rec.kind === "courses" ? await resolveCourses([...rec.primary, ...rec.later]) : [];

    // Whitelisted answers only, and a fixed type so this row can never look like a rating.
    const response = await prisma.surveyResponse.create({
      data: {
        email: a.email,
        answers: {
          type: "course_finder",
          v: SURVEY_VERSION,
          name: a.name,
          classNumber: a.classNumber,
          classBand: a.classBand,
          experience: a.experience,
          language: a.language,
          recommended: rec,
          courseIds: courses.map((c) => c.id),
          ...(a.legacy ? { legacy: a.legacy } : {}),
        },
        result: rec.kind === "package" ? "zenalpha" : "courses",
      },
    });

    // Recommendation email (fire-and-forget; no user data in logs)
    const mail = buildRecommendationEmail({
      firstName: a.name.split(" ")[0] || "there",
      rec,
      courses,
      baseUrl: SITE_URL,
    });
    Promise.resolve(sendEmail(a.email, mail.subject, mail.html)).catch(() => {});

    const result: SurveyResult = { v: SURVEY_VERSION, classBand: a.classBand, recommendation: rec, courses };
    return NextResponse.json({
      success: true,
      message: "Survey submitted successfully.",
      responseId: response.id,
      recommendation: legacyShape(rec, courses),
      result,
    });
  } catch (error) {
    console.error("Survey submit error:", error);
    return NextResponse.json({ success: false, message: "Internal server error." }, { status: 500 });
  }
}
