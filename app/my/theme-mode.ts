"use client";
import { useSyncExternalStore } from "react";

/**
 * Light / Dark for My Classroom — same as the mobile app:
 * Dark ("Purple night") is the default here (the mobile app starts Light); the choice is saved on this device.
 * The classroom layout puts `ck-light` or `ck-dark` on <html>; app/my/theme.css does the colours.
 */
export type ThemeMode = "light" | "dark";

const KEY = "ck_theme";
const EVENT = "ck:theme";

export function getThemeMode(): ThemeMode {
  // Dark ("purple night") until the student picks Light with the top-bar button.
  try { return localStorage.getItem(KEY) === "light" ? "light" : "dark"; } catch { return "dark"; }
}

export function setThemeMode(mode: ThemeMode) {
  try {
    localStorage.setItem(KEY, mode);
    localStorage.removeItem("ck_ce_theme"); // the code editor follows the classroom again
  } catch { /* private mode: still switches for this visit */ }
  applyThemeClass(mode);
  window.dispatchEvent(new Event(EVENT));
}

/** Put the mode class on <html> (so pop-ups drawn outside the layout get it too). */
export function applyThemeClass(mode: ThemeMode | null) {
  const el = document.documentElement;
  el.classList.remove("ck-light", "ck-dark");
  if (mode) el.classList.add(mode === "dark" ? "ck-dark" : "ck-light");
}

function subscribe(cb: () => void) {
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) cb(); };
  window.addEventListener(EVENT, cb);
  window.addEventListener("storage", onStorage);
  return () => { window.removeEventListener(EVENT, cb); window.removeEventListener("storage", onStorage); };
}

/** Current mode; re-renders when it changes (also from another tab). */
export function useThemeMode(): ThemeMode {
  return useSyncExternalStore(subscribe, getThemeMode, () => "dark");
}
