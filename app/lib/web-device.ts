/**
 * Website (browser) identity for the device limit. A random id is kept in this
 * browser's localStorage. Browsers are their own group ("website"), with their
 * own limit, separate from phones and the desktop app.
 * Browser-only — import from client components.
 */
const KEY = "ck_web_device_id";

export interface WebDevice {
  id: string;
  kind: "desktop";
  name: string;
  platform: "web";
  appVersion: string;
}

function browserName(ua: string): string {
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\//.test(ua)) return "Opera";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Browser";
}

function osName(ua: string): string {
  if (/Windows/.test(ua)) return "Windows";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Mac OS X/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return "";
}

export function getWebDevice(): WebDevice | null {
  if (typeof window === "undefined") return null;
  let id = "";
  try { id = localStorage.getItem(KEY) || ""; } catch { /* storage blocked */ }
  if (!/^[A-Za-z0-9._:-]{8,100}$/.test(id)) {
    const rnd = typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
    id = `w-${rnd}`;
    try { localStorage.setItem(KEY, id); } catch { /* ignore */ }
  }
  const ua = navigator.userAgent || "";
  const os = osName(ua);
  return {
    id,
    kind: "desktop",
    name: `${browserName(ua)} browser${os ? ` on ${os}` : ""}`,
    platform: "web",
    appVersion: "web",
  };
}

// ── Device limit: "use this device instead?" ───────────────────────────────

/** A registered device the student can choose to sign out (from a DEVICE_LIMIT answer). */
export interface DeviceChoice {
  deviceId: string;
  name: string;
  platform: string;
  kind: string;
  lastSeenAt: string;
}

/** The server's DEVICE_LIMIT answer (HTTP 409). */
export interface DeviceLimitData {
  message?: string;
  group?: "mobile" | "desktop" | "web" | "any";
  max?: number;
  devices?: DeviceChoice[];
  switchesLeft?: number;
}

/** Shows the alert and the device list. Resolves to the chosen deviceId, or null if the student cancels. */
export type AskDeviceChoice = (data: DeviceLimitData) => Promise<string | null>;

/** Words for the alert: "phones or tablets" / "desktops" / "websites (browsers)". */
export const DEVICE_GROUP_WORDS = {
  mobile: { plural: "phones or tablets", use: "phone" },
  desktop: { plural: "desktops", use: "desktop" },
  web: { plural: "websites (browsers)", use: "website" },
  any: { plural: "devices", use: "device" },
} as const;

export type DeviceAttempt<T> = { done: T } | { limit: DeviceLimitData };

/**
 * Runs a sign-in. If the server says the device limit is reached, asks the
 * student which device to sign out and runs the SAME sign-in again (same
 * password / email code, nothing to type twice). Resolves to null if the
 * student cancels. Other errors are thrown by `attempt`.
 */
export async function signInWithDeviceChoice<T>(
  attempt: (replaceDeviceId?: string) => Promise<DeviceAttempt<T>>,
  ask: AskDeviceChoice,
): Promise<T | null> {
  let chosen: string | undefined;
  for (let i = 0; i < 3; i++) {
    const r = await attempt(chosen);
    if ("done" in r) return r.done;
    const id = await ask(r.limit);
    if (!id) return null;
    chosen = id;
  }
  throw new Error("Could not switch the device. Please try again.");
}

/**
 * Ties a sign-in that has no device yet (Google, app-to-website handoff) to
 * this browser. Resolves to the token to keep (a new one tied to this browser),
 * or null if the student cancelled. Throws Error(message) on other failures.
 */
export async function bindWebDevice(token: string, ask: AskDeviceChoice): Promise<string | null> {
  return signInWithDeviceChoice<string>(async (replaceDeviceId) => {
    const res = await fetch("/api/auth/device", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ device: getWebDevice(), choose: true, replaceDeviceId }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) return { done: typeof data.token === "string" ? data.token : token };
    if (data.code === "DEVICE_LIMIT") return { limit: data as DeviceLimitData };
    throw new Error(data.message || "Could not sign you in on this browser. Please try again.");
  }, ask);
}
