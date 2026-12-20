"use client";
import { useEffect, useRef } from "react";

/**
 * Media rules shared by the classroom (same as the mobile app):
 *  - Codo's voice stops when the student changes tab, opens something else or hides the page.
 *  - The lesson video pauses when the student starts answering the quiz or an exercise
 *    (not when the tab is only opened), and plays again once it is completed.
 */
const STOP_CODO = "ck:stop-codo";
const PAUSE_LESSON = "ck:pause-lesson-video";

/** Stop every Codo voice that is playing on this page. */
export function stopCodoVoice() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STOP_CODO));
}

const RESUME_LESSON = "ck:resume-lesson-video";

/** Pause the lesson video (the student has started answering the quiz or an exercise). */
export function pauseLessonVideo() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PAUSE_LESSON));
}

/** Carry on with the lesson video after the quiz or exercise is done
 *  (only plays again if pauseLessonVideo() was what paused it). */
export function resumeLessonVideo() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(RESUME_LESSON));
}

/** Run `resume` when someone calls resumeLessonVideo(). */
export function useLessonVideoResume(resume: () => void) {
  const fn = useRef(resume);
  useEffect(() => { fn.current = resume; });
  useEffect(() => {
    const on = () => fn.current();
    window.addEventListener(RESUME_LESSON, on);
    return () => window.removeEventListener(RESUME_LESSON, on);
  }, []);
}

const QUIZ_ATTEMPTED = "ck:quiz-attempted";

/** The student answered a quiz question (Codo no longer asks "take the quiz?" for this lesson). */
export function quizAttempted(lessonId: string) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(QUIZ_ATTEMPTED, { detail: lessonId }));
}

/** Run `fn(lessonId)` when someone calls quizAttempted(). */
export function useQuizAttempted(fn: (lessonId: string) => void) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; });
  useEffect(() => {
    const on = (e: Event) => ref.current(String((e as CustomEvent).detail || ""));
    window.addEventListener(QUIZ_ATTEMPTED, on);
    return () => window.removeEventListener(QUIZ_ATTEMPTED, on);
  }, []);
}

/** Run `stop` when someone calls stopCodoVoice() or the page is hidden. */
export function useCodoStop(stop: () => void) {
  const fn = useRef(stop);
  useEffect(() => { fn.current = stop; });
  useEffect(() => {
    const onStop = () => fn.current();
    const onVis = () => { if (document.hidden) fn.current(); };
    window.addEventListener(STOP_CODO, onStop);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener(STOP_CODO, onStop);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
}

/** Run `pause` when someone calls pauseLessonVideo(). */
export function useLessonVideoPause(pause: () => void) {
  const fn = useRef(pause);
  useEffect(() => { fn.current = pause; });
  useEffect(() => {
    const on = () => fn.current();
    window.addEventListener(PAUSE_LESSON, on);
    return () => window.removeEventListener(PAUSE_LESSON, on);
  }, []);
}
