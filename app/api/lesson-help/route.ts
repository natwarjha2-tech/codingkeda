import { NextRequest } from "next/server";
import { prisma } from "@/app/lib/prisma";
import { requireAuth } from "@/app/lib/middleware";
import { apiSuccess, apiError } from "@/app/lib/response";
import { callGeminiDetailed, callGeminiStream, isGeminiConfigured, type GeminiFailure } from "@/app/lib/gemini";
import { codoErrorFor, codoErrorResponse, isOurProblem } from "@/app/lib/codo-errors";
import { checkParentConsent } from "@/app/services/parent-consent.service";
import { searchChunks, resolveSources } from "@/app/lib/rag";
import { synthesizeSpeech } from "@/app/lib/tts";
import { hasOptionA, isCurrentVoice, matchesQuizFixes } from "@/app/lib/speech-text";
import { logger } from "@/app/lib/logger";

type HelpSource = { name: string; fileUrl: string | null; snippet: string };

/**
 * Build a Response that serves an already-cached help entry.
 * Streaming clients get the text in one `text` frame + a `done` frame (with
 * audio); non-streaming clients get the usual JSON (plus `audio` when stored).
 */
function serveCached(
  entry: {
    helpText: string;
    audioBase64: string | null;
    voice: string | null;
    source: string | null;
    sources: unknown;
  },
  stage: string,
  wantStream: boolean
): Response {
  const sources = Array.isArray(entry.sources) ? entry.sources : [];
  if (wantStream) {
    const encoder = new TextEncoder();
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        const send = (obj: unknown) =>
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
        send({ type: "text", chunk: entry.helpText });
        send({
          type: "done",
          stage,
          help: entry.helpText,
          source: entry.source || "ai",
          sources,
          audio: entry.audioBase64 || null,
          voice: entry.voice || null,
          cached: true,
        });
        controller.close();
      },
    });
    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  }
  return apiSuccess({
    stage,
    help: entry.helpText,
    source: entry.source || "ai",
    sources,
    audio: entry.audioBase64 || null,
    voice: entry.voice || null,
    cached: true,
  });
}

/**
 * Persist a freshly generated help answer (text) and, best-effort, its audio,
 * so the next student gets both instantly. Audio is synthesized here (once)
 * and stored. Never throws — caching is best-effort.
 */
async function persistHelp(
  kind: string,
  itemId: string,
  stage: string,
  helpText: string,
  source: string,
  sources: HelpSource[],
  // Optional pre-synthesized audio: when the caller already generated the voice
  // (e.g. the streaming path, so it can send audio in the `done` frame), pass it
  // here so we DON'T call ElevenLabs a second time.
  presynth?: { audio: string; voice: string } | null
): Promise<void> {
  if (!itemId || !helpText) return;
  try {
    // Reuse pre-synthesized audio if provided; else synthesize once.
    const tts = presynth ?? (await synthesizeSpeech(helpText, { quizId: kind === "quiz" ? itemId : undefined }).catch(() => null));
    await prisma.lessonHelpCache.upsert({
      where: { kind_itemId_stage: { kind, itemId, stage } },
      create: {
        kind,
        itemId,
        stage,
        helpText,
        audioBase64: tts?.audio ?? null,
        voice: tts?.voice ?? null,
        source,
        sources: sources as unknown as object,
      },
      update: {
        helpText,
        audioBase64: tts?.audio ?? null,
        voice: tts?.voice ?? null,
        source,
        sources: sources as unknown as object,
      },
    });
  } catch (e) {
    logger.warn("lesson-help", "cache_persist_failed", { error: (e as Error)?.message });
  }
}

// Streaming needs a dynamic, non-cached response (no static optimization or
// edge buffering) so SSE chunks reach the client as they are produced.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/lesson-help
 * Kid-friendly "Help" for a quiz question or an exercise.
 *
 * Body: {
 *   kind: "quiz" | "exercise",
 *   quizId?: string,       // required when kind === "quiz"
 *   exerciseId?: string,   // required when kind === "exercise"
 *   stage: "hint" | "answer",
 * }
 *
 * Pedagogy (best for kids):
 *   - stage "hint"   -> a gentle nudge, NEVER the answer. Encourages thinking.
 *   - stage "answer" -> the correct answer (from stored ground truth) PLUS a
 *                       simple "why", grounded in the lesson's study material
 *                       (RAG). Falls back to the stored explanation / general
 *                       Gemini if nothing relevant is indexed.
 *
 * The correct answer itself always comes from the database (quiz.answer /
 * exercise solution), so it is never an AI guess. The AI only writes the
 * kid-friendly reasoning around it.
 */
export async function POST(req: NextRequest) {
  try {
    const { error, user } = requireAuth(req);
    if (error) return error;
    const consentError = await checkParentConsent(user);
    if (consentError) return consentError;

    if (!isGeminiConfigured()) {
      logger.error("lesson-help", "ai_provider_unavailable", { reason: "not_configured" });
      return codoErrorResponse(codoErrorFor("not_configured"));
    }

    const body = await req.json();
    const kind: string = body?.kind;
    // Hint stage removed — Codo always gives the full solution directly.
    // We keep `stage = "answer"` so existing LessonHelpCache entries
    // (keyed by stage) are reused, and old clients sending stage:"hint"
    // also get the solution (the key is just remapped).
    const stage = "answer";
    // Opt-in streaming: when the client sends { stream: true } we return an
    // SSE stream (text chunks, then a final meta frame). Older/other clients
    // omit the flag and keep getting the plain JSON response unchanged.
    const wantStream: boolean = body?.stream === true;

    if (kind !== "quiz" && kind !== "exercise") {
      return apiError(400, "kind must be 'quiz' or 'exercise'.");
    }

    // The item this help is for (same id for every student).
    const itemId: string = (kind === "quiz" ? body?.quizId : body?.exerciseId) || "";
    if (!itemId) {
      return apiError(400, `${kind === "quiz" ? "quizId" : "exerciseId"} is required.`);
    }

    // ---- Read-through cache: if a previous student already generated this
    // (kind,itemId,stage), serve the stored text + audio INSTANTLY. No Gemini,
    // no RAG, no TTS. This is the whole point — only the first student waits.
    try {
      const hit = await prisma.lessonHelpCache.findUnique({
        where: { kind_itemId_stage: { kind, itemId, stage } },
      });
      if (hit && hit.helpText) {
        // Audio saved before the "option A" voice fix said "option uh", or before
        // this quiz's pronunciation fixes were added/changed on the server. Re-make
        // just that audio once (text unchanged) and save it over the old audio,
        // so this and every later student hears it right.
        const quizId = kind === "quiz" ? itemId : undefined;
        const staleOptionA = !isCurrentVoice(hit.voice) && hasOptionA(hit.helpText);
        const staleFixes = !matchesQuizFixes(hit.voice, quizId);
        if (hit.audioBase64 && (staleOptionA || staleFixes)) {
          const tts = await synthesizeSpeech(hit.helpText, { quizId }).catch(() => null);
          if (tts) {
            await prisma.lessonHelpCache
              .update({ where: { id: hit.id }, data: { audioBase64: tts.audio, voice: tts.voice } })
              .catch(() => {});
            return serveCached({ ...hit, audioBase64: tts.audio, voice: tts.voice }, stage, wantStream);
          }
        }
        return serveCached(hit, stage, wantStream);
      }
    } catch (e) {
      // Cache lookup failed (e.g. table missing before migration) — just
      // generate live. Never block the student on a cache error.
      logger.warn("lesson-help", "cache_lookup_failed", { error: (e as Error)?.message });
    }

    // ---- Load the item + its lesson/course for RAG scoping ----------------
    let questionText = "";
    let correctAnswerText = ""; // ground-truth answer (never AI-guessed)
    let correctLetter = "";     // just the option letter (e.g. "C") for quizzes
    let storedExplanation = "";
    let courseId: string | null = null;
    let topicLabel = "";

    if (kind === "quiz") {
      if (!body?.quizId) return apiError(400, "quizId is required.");
      const quiz = await prisma.quiz.findUnique({
        where: { id: body.quizId },
        include: { lesson: { select: { title: true, module: { select: { courseId: true } } } } },
      });
      if (!quiz) return apiError(404, "Quiz not found.");

      const options = Array.isArray(quiz.options) ? (quiz.options as unknown[]) : [];
      const letters = ["A", "B", "C", "D", "E", "F"];
      const optionsText = options
        .map((o, i) => `${letters[i]}. ${String(o)}`)
        .join("\n");
      questionText = `${quiz.question}\n${optionsText}`;
      const correctIdx = Number(quiz.answer);
      correctLetter = letters[correctIdx] || `Option ${correctIdx + 1}`;
      correctAnswerText =
        options[correctIdx] !== undefined
          ? `${letters[correctIdx]}. ${String(options[correctIdx])}`
          : `Option ${correctIdx + 1}`;
      storedExplanation = quiz.explanation || "";
      courseId = quiz.lesson?.module?.courseId ?? null;
      topicLabel = quiz.lesson?.title || "this lesson";
    } else {
      if (!body?.exerciseId) return apiError(400, "exerciseId is required.");
      const ex = await prisma.exercise.findUnique({
        where: { id: body.exerciseId },
        include: { lesson: { select: { title: true, module: { select: { courseId: true } } } } },
      });
      if (!ex) return apiError(404, "Exercise not found.");

      questionText = `${ex.title}\n${ex.description}`;
      // Prefer admin best solution, then stored solution.
      const best = ex.bestSolution ? JSON.stringify(ex.bestSolution) : "";
      correctAnswerText = ex.solution || best || "";
      storedExplanation = ex.explanation || "";
      courseId = ex.lesson?.module?.courseId ?? null;
      topicLabel = ex.lesson?.title || "this lesson";
    }

    // ---- Pull supporting study material via RAG (best-effort) -------------
    let material = "";
    // Sources shown to the student: the document(s) the explanation drew from,
    // each with a name, a file URL to open, and a short "search for this"
    // snippet so the student can Ctrl+F it inside a large PDF.
    let sources: { name: string; fileUrl: string | null; snippet: string }[] = [];
    try {
      const matches = await searchChunks(questionText, {
        topK: 4,
        courseId,
        maxDistance: 0.6, // a bit looser than chat — help should try harder
      });
      if (matches.length > 0) {
        material = matches
          .map((m, i) => `[Source ${i + 1}: ${m.title}]\n${m.content}`)
          .join("\n\n---\n\n");

        sources = await resolveSources(matches);
      }
    } catch (e) {
      logger.warn("lesson-help", "rag_failed", { error: (e as Error)?.message });
    }

    // ---- Build the stage-appropriate prompt -------------------------------
    const materialBlock = material
      ? `STUDY MATERIAL (use this to explain simply):\n${material}\n`
      : storedExplanation
      ? `TEACHER NOTE (use this to explain simply):\n${storedExplanation}\n`
      : "";

    // Always show the full answer — hint stage removed.
    // Pick one of 5 fixed sign-offs at random so the ending is varied but
    // controlled (never the old "keep exploring/learning" phrasing).
    const CODO_CLOSINGS = [
      "You are doing great, Codo squad!",
      "You nailed it, Codo squad!",
      "Shabaash, Codo squad!",
      "You're a superstar, Codo squad!",
      "Well tried, Codo squad!",
    ];
    const closingLine = CODO_CLOSINGS[Math.floor(Math.random() * CODO_CLOSINGS.length)];

    // Rule 1 differs for quiz (state only the OPTION LETTER, never read the
    // option's text/code) vs exercise (no letters — state the answer normally).
    const answerRule =
      kind === "quiz"
        ? `1. Start by stating the correct answer using ONLY its OPTION LETTER as a
   COMPLETE sentence — e.g. "Sahi answer option ${correctLetter || "C"} hai." or
   "The correct answer is option ${correctLetter || "C"}." Do NOT read out or
   repeat the option's text/code/value when stating the answer (e.g. do NOT say
   "option C printf"). Just the letter. Then explain in the next sentences.`
        : `1. Clearly state the correct answer as a COMPLETE sentence, then explain.`;

    // Full answer: ground truth + kid-friendly reasons.
    const prompt = `You are Codo, a warm, encouraging AI buddy for kids on the CodingKida learning app.
The child is working on a ${kind} about "${topicLabel}" and asked to see the answer.

The CORRECT answer (ground truth — trust this completely) is:
${correctAnswerText || "(not available)"}

Write a short, friendly explanation for a child:
${answerRule}
2. Explain WHY it is correct, in simple words, using ONLY the material/teacher note below when available. Do not invent facts.
3. Keep it short, warm, and encouraging (a couple of short sentences; one emoji is fine).
4. Reply in simple HINGLISH — everyday spoken Hindi (Devanagari) MIXED with common
   English words, the way Indian kids and teachers actually talk. Example style:
   "सही answer B है क्योंकि ye loop हर number को check करता है".
   IMPORTANT: Write ALL Hindi words in DEVANAGARI script (e.g. बढ़िया, सही, क्योंकि)
   — never in Roman/Latin letters (NOT "badhiya", NOT "sahi"). Devanagari makes
   the voice pronounce Hindi correctly. Only English words stay in Latin letters.
5. Use EASY, common Hindi words only. Do NOT use hard/formal/literary Hindi
   (avoid words like कार्यक्रम, चर, पुनरावृत्ति, अनुक्रमणिका). Keep technical terms,
   programming keywords, code, and option letters (A/B/C/D) in ENGLISH — don't
   translate them. If a Hindi word would be hard for a 10-year-old, use the
   simple English word instead.
6. END with EXACTLY ONE of these five closing lines, chosen at random, written
   on its own as the last line (do not modify the wording):
   - "You are doing great, Codo squad!"
   - "You nailed it, Codo squad!"
   - "Shabaash, Codo squad!"
   - "You're a superstar, Codo squad!"
   - "Well tried, Codo squad!"
   Use "${closingLine}" this time.
   STRICT: Do NOT write any other closing. Do NOT use "keep exploring",
   "keep learning", or "keep rocking". Nothing after the closing line.
${materialBlock}
QUESTION:
${questionText}

Your explanation:`;

    // Metadata the client needs once the full answer is known.
    const sourceType = material ? "study_material" : storedExplanation ? "teacher_note" : "ai";
    const outSources = material ? sources : [];

    // ---- Streaming path (opt-in): forward text as Gemini produces it ------
    if (wantStream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (obj: unknown) =>
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
          let full = "";
          let failureCause: GeminiFailure | null = null;
          try {
            for await (const piece of callGeminiStream(prompt, {
              temperature: 0.5,
              // Hindi (Devanagari) uses several tokens per character, so a low
              // cap truncates the answer mid-sentence. 1024 gives it room to
              // finish while still being a short, kid-friendly explanation.
              maxOutputTokens: 1024,
            })) {
              full += piece;
              send({ type: "text", chunk: piece });
            }
          } catch {
            // fall through — handled by the empty-check below
          }

          // Nothing streamed (model busy) — try a one-shot fallback so the
          // child is never left stuck.
          if (!full) {
            const { text: oneShot, failure } = await callGeminiDetailed(prompt, {
              temperature: 0.5,
              maxOutputTokens: 1024, // Hindi needs more tokens; avoid truncation
              timeoutMs: 30_000,
            });
            failureCause = failure;
            if (oneShot) {
              full = oneShot;
              send({ type: "text", chunk: oneShot });
            } else if (stage === "answer" && (correctAnswerText || storedExplanation)) {
              full =
                `The correct answer is: ${correctAnswerText}` +
                (storedExplanation ? `\n\nWhy: ${storedExplanation}` : "");
              send({ type: "text", chunk: full });
            }
          }

          // Synthesize the voice (Codo's cloned voice via ElevenLabs) BEFORE
          // the done frame, so the client gets the audio immediately — on the
          // wrong-answer prefetch this means the audio is in memory the instant
          // the student taps Codo (no second /api/tts call). Done once; reused
          // by persistHelp so ElevenLabs is NOT called twice.
          const doneSource = full ? sourceType : "stored";
          let synth: { audio: string; voice: string } | null = null;
          if (full) {
            synth = await synthesizeSpeech(full, { quizId: kind === "quiz" ? itemId : undefined }).catch(() => null);
          }

          // Final metadata frame: full text + source attribution + audio.
          // No answer at all: say why (busy / technical problem), same wording as the chat.
          const noAnswer = full ? null : codoErrorFor(failureCause ?? "busy");
          if (noAnswer) logger.warn("lesson-help", "no_answer", { userId: user!.userId, kind, reason: failureCause });
          send({
            type: "done",
            stage,
            help: full,
            source: doneSource,
            sources: outSources,
            audio: synth?.audio ?? null,
            voice: synth?.voice ?? null,
            ...(noAnswer ? { code: noAnswer.code, message: noAnswer.message } : {}),
          });
          controller.close();

          if (full) {
            logger.success("lesson-help", "help_streamed", {
              userId: user!.userId, kind, stage, usedMaterial: !!material,
            });
            // Persist text + the ALREADY-synthesized audio so the next student
            // gets both instantly from DB. Passing `synth` avoids a 2nd TTS call.
            await persistHelp(kind, itemId, stage, full, doneSource, outSources, synth);
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    // ---- Non-streaming path (unchanged shape for other clients) -----------
    // Hindi (Devanagari) uses several tokens per character; a low cap would cut
    // the answer short. 1024 lets it finish while staying brief.
    const { text: answer, failure } = await callGeminiDetailed(prompt, {
      temperature: 0.5,
      maxOutputTokens: 1024,
      timeoutMs: 30_000,
    });

    if (!answer) {
      // Last-resort fallback so the child is never left stuck.
      if (stage === "answer" && (correctAnswerText || storedExplanation)) {
        return apiSuccess({
          stage,
          help:
            `The correct answer is: ${correctAnswerText}` +
            (storedExplanation ? `\n\nWhy: ${storedExplanation}` : ""),
          source: "stored",
        });
      }
      (isOurProblem(failure) ? logger.error : logger.warn)("lesson-help", "no_answer", { userId: user!.userId, kind, reason: failure });
      return codoErrorResponse(codoErrorFor(failure ?? "busy"));
    }

    logger.success("lesson-help", "help_generated", {
      userId: user!.userId,
      kind,
      stage,
      usedMaterial: !!material,
    });

    // Synthesize the voice once (Codo's cloned voice) so we can both return it
    // to this client AND store it — ElevenLabs is called only once.
    const synth = await synthesizeSpeech(answer, { quizId: kind === "quiz" ? itemId : undefined }).catch(() => null);

    // Persist text + the already-synthesized audio so the next student is instant.
    await persistHelp(kind, itemId, stage, answer, sourceType, outSources, synth);

    return apiSuccess({
      stage,
      help: answer,
      source: sourceType,
      sources: outSources,
      // Include the audio we just synthesized so the client plays it without a
      // second /api/tts round-trip.
      audio: synth?.audio ?? null,
      voice: synth?.voice ?? null,
    });
  } catch (err) {
    logger.error("lesson-help", "unhandled_error", { error: (err as Error)?.message });
    return codoErrorResponse(codoErrorFor("server"));
  }
}


