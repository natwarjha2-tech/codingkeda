"use client";
import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { bindWebDevice } from "@/app/lib/web-device";
import { useDeviceChoice } from "@/hooks/useDeviceChoice";

/**
 * /auth/handoff?code=…  — opened by the CodingKida apps.
 * Swaps the one-time code for a website sign-in, removes the code from the
 * address bar, and opens the page the app asked for (e.g. the payment page),
 * so the student doesn't have to sign in again.
 */
function HandoffContent() {
  const searchParams = useSearchParams();
  const { ask: askDevice, dialog: deviceDialog } = useDeviceChoice();
  const [failed, setFailed] = useState("");
  // Run once. Removing the code from the address bar (below) makes Next.js report
  // new, empty search params; without this guard that second run showed
  // "This link is not complete" for a moment before the first run finished.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const code = searchParams.get("code") || "";
    // Don't leave the code in the address bar or history.
    try { window.history.replaceState(null, "", "/auth/handoff"); } catch { /* ignore */ }
    if (!code) { setFailed("This link is not complete. Please try again from the app."); return; }

    (async () => {
      try {
        const res = await fetch("/api/auth/web-handoff/redeem", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.token) {
          setFailed(data.message || "This link has expired. Please try again from the app.");
          return;
        }
        // Device limit: tie this browser to a website slot (the student chooses one to sign out if full).
        const token = await bindWebDevice(data.token, askDevice);
        if (!token) {
          setFailed("Sign-in cancelled. This account is already signed in on the maximum number of websites (browsers).");
          return;
        }
        localStorage.setItem("token", token);
        localStorage.setItem("ck_token", token);
        localStorage.setItem("userEmail", data.user?.email || "");
        localStorage.setItem("user", JSON.stringify({ ...data.user, loginMethod: "app" }));
        const next = typeof data.next === "string" && data.next.startsWith("/") && !data.next.startsWith("//") ? data.next : "/dashboard";
        window.location.replace(next);
      } catch (err) {
        setFailed(err instanceof Error && err.message ? err.message : "Could not reach CodingKida. Check your internet connection and try again.");
      }
    })();
  }, [searchParams, askDevice]);

  return (
    <div style={{ minHeight: "100vh", background: "#0f0f1a", display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16, padding: 24, textAlign: "center" }}>
      {failed ? (
        <>
          <p style={{ color: "#fca5a5", fontSize: "0.95rem", maxWidth: 360 }}>{failed}</p>
          <a href="/login" style={{ color: "#a78bfa", fontWeight: 600 }}>Sign in on the website instead</a>
        </>
      ) : (
        <>
          <div style={{ width: 44, height: 44, border: "4px solid rgba(108,71,255,0.3)", borderTopColor: "#6c47ff", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.9rem" }}>Opening securely…</p>
          <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
        </>
      )}
      {deviceDialog}
    </div>
  );
}

export default function HandoffPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: "#0f0f1a" }} />}>
      <HandoffContent />
    </Suspense>
  );
}
