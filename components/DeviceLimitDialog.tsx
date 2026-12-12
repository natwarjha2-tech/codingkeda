"use client";
import { useState } from "react";
import { Monitor, Smartphone, Globe, X } from "lucide-react";
import { DEVICE_GROUP_WORDS, type DeviceChoice, type DeviceLimitData } from "@/app/lib/web-device";

/**
 * Device limit dialog (like Hotstar). Step 1: an alert "Use this website instead?".
 * Step 2 (after Yes): the student's other devices of this kind; picking one signs
 * it out and continues the sign-in with the same password / email code.
 * Always used through useDeviceChoice().
 */

const fmt = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
};

function DeviceIcon({ d }: { d: DeviceChoice }) {
  const Icon = d.platform === "web" ? Globe : d.kind === "mobile" ? Smartphone : Monitor;
  return <Icon size={20} className="text-purple-500 shrink-0" />;
}

export default function DeviceLimitDialog({
  data,
  onChoose,
  onCancel,
}: {
  data: DeviceLimitData;
  onChoose: (deviceId: string) => void;
  onCancel: () => void;
}) {
  const [step, setStep] = useState<"alert" | "list">("alert");
  const [selected, setSelected] = useState("");
  const words = DEVICE_GROUP_WORDS[data.group ?? "any"];
  const devices = data.devices ?? [];
  const left = typeof data.switchesLeft === "number" ? data.switchesLeft : null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center px-4"
      style={{ background: "rgba(0,0,0,0.55)", backdropFilter: "blur(8px)" }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="device-limit-title"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl relative">
        <button onClick={onCancel} aria-label="Close" className="absolute top-3 right-3 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100">
          <X size={14} />
        </button>

        {step === "alert" ? (
          <>
            <h3 id="device-limit-title" className="text-lg font-extrabold text-slate-900 mb-2">Device limit reached</h3>
            <p className="text-sm text-slate-600 mb-1">
              This account is already signed in on the maximum of {data.max ?? "your"} {words.plural}.
            </p>
            <p className="text-sm font-semibold text-slate-800 mb-5">Use this {words.use} instead?</p>
            <div className="flex gap-3">
              <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200">No</button>
              <button
                onClick={() => (devices.length ? setStep("list") : onCancel())}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700"
              >
                Yes
              </button>
            </div>
          </>
        ) : (
          <>
            <h3 id="device-limit-title" className="text-lg font-extrabold text-slate-900 mb-1">Choose a device to sign out</h3>
            <p className="text-xs text-slate-500 mb-4">
              To use CodingKida on this {words.use}, first sign out from one of these. You will stay signed in here with the same {" "}
              password or code.
            </p>
            <div className="space-y-2 mb-4 max-h-64 overflow-y-auto">
              {devices.map((d) => (
                <label
                  key={d.deviceId}
                  className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors ${selected === d.deviceId ? "border-purple-500 bg-purple-50" : "border-slate-200 hover:bg-slate-50"}`}
                >
                  <input type="radio" name="device" value={d.deviceId} checked={selected === d.deviceId} onChange={() => setSelected(d.deviceId)} className="accent-purple-600" />
                  <DeviceIcon d={d} />
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-slate-800 truncate">{d.name}</span>
                    {fmt(d.lastSeenAt) && <span className="block text-xs text-slate-500">Last used {fmt(d.lastSeenAt)}</span>}
                  </span>
                </label>
              ))}
            </div>
            {left !== null && (
              <p className="text-xs text-slate-400 mb-3">
                You can change your {words.use} {left} more time{left === 1 ? "" : "s"} this month.
              </p>
            )}
            <div className="flex gap-3">
              <button onClick={onCancel} className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200">Cancel</button>
              <button
                disabled={!selected}
                onClick={() => onChoose(selected)}
                className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white bg-purple-600 hover:bg-purple-700 disabled:opacity-50"
              >
                Sign out &amp; continue
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
