"use client";
import { useEffect, useRef } from "react";

/**
 * Media rules shared by the classroom (same as the mobile app):
 *  - Codo's voice stops when the student changes tab, opens something else or hides the page.
 *  - The lesson video pauses when the quiz or an exercise starts.
 */
const STOP_CODO = "ck:stop-codo";
const PAUSE_LESSON = "ck:pause-lesson-video";

/** Stop every Codo voice that is playing on this page. */
export function stopCodoVoice() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(STOP_CODO));
}

/** Pause the lesson video (the quiz or an exercise is starting). */
export function pauseLessonVideo() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(PAUSE_LESSON));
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
