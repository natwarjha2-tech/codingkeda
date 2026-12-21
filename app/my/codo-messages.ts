import { ApiError } from "./api";

/**
 * What to show when a Codo request fails in the browser.
 *  - The server answered with a Codo message (busy, technical problem, ...): show it.
 *  - No internet: say so (the server never saw the question, so nothing was charged).
 *  - The server is down / restarting (502/503/504 without our message): technical problem.
 */
export const CODO_OFFLINE =
  "📶 Codo couldn't reach CodingKida. Please check your internet connection and ask again.";
export const CODO_DOWN =
  "🛠️ CodingKida is having a technical problem right now. It's not your fault. Please try again in a few minutes. " +
  "If this keeps happening, please write to CodingKida support at codingkidaiscooking@gmail.com.";

export function codoErrorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (typeof e.data?.code === "string" && e.message) return e.message; // our own Codo message
    if (e.status >= 500 || e.status === 0) return CODO_DOWN; // nginx 502/504 page, crash
    return e.message || CODO_DOWN;
  }
  return CODO_OFFLINE; // fetch() itself failed: no connection
}
