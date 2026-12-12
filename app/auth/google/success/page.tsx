"use client";
import { useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { bindWebDevice } from "@/app/lib/web-device";
import { useDeviceChoice } from "@/hooks/useDeviceChoice";
import { consentBlocked } from "@/app/lib/consent-client";

function GoogleSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ask: askDevice, dialog: deviceDialog } = useDeviceChoice();
  const started = useRef(false); // run once (React dev mode runs effects twice; the device dialog must not open twice)

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = searchParams.get("token");
    const userRaw = searchParams.get("user");

    if (!token || !userRaw) {
      router.replace("/login?error=google_failed");
      return;
    }

    (async () => {
      try {
        const user = JSON.parse(decodeURIComponent(userRaw));

        // Device limit: tie this Google sign-in to this browser. If the website limit is
        // reached, the student chooses which browser to sign out.
        const finalToken = await bindWebDevice(token, askDevice);
        if (!finalToken) {
          router.replace("/login"); // cancelled
          return;
        }

        localStorage.setItem("token", finalToken);
        localStorage.setItem("ck_token", finalToken);
        localStorage.setItem("userEmail", user.email || "");
        localStorage.setItem("user", JSON.stringify({ ...user, loginMethod: "google" }));

        // Under 18 and the parent isn't verified yet (deadline passed): finish that first.
        window.location.href = (await consentBlocked(finalToken)) ? "/parent-consent" : "/dashboard";
      } catch (err) {
        // Server messages (e.g. "device changed 5 times, contact support") are shown as before.
        if (err instanceof Error && !(err instanceof SyntaxError) && err.message) window.alert(err.message);
        router.replace("/login?error=google_failed");
      }
    })();
  }, [searchParams, router, askDevice]);

  return (
    <div style={{
      minHeight: "100vh",
      background: "#0f0f1a",
      display: "flex",
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "column",
      gap: "16px",
    }}>
      <div style={{
        width: "48px", height: "48px",
        border: "4px solid rgba(108,71,255,0.3)",
        borderTopColor: "#6c47ff",
        borderRadius: "50%",
        animation: "spin 0.8s linear infinite",
      }} />
      <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.9rem" }}>
        Signing you in with Google...
      </p>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      {deviceDialog}
    </div>
  );
}

export default function GoogleSuccessPage() {
  return (
    <Suspense fallback={
      <div style={{ minHeight: "100vh", background: "#0f0f1a", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <p style={{ color: "rgba(255,255,255,0.6)" }}>Loading...</p>
      </div>
    }>
      <GoogleSuccessContent />
    </Suspense>
  );
}
