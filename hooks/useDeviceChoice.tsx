"use client";
import { useCallback, useRef, useState, type ReactNode } from "react";
import DeviceLimitDialog from "@/components/DeviceLimitDialog";
import type { AskDeviceChoice, DeviceLimitData } from "@/app/lib/web-device";

/**
 * Returns `ask` (pass it to signInWithDeviceChoice / bindWebDevice) and `dialog`
 * (render it once in the page). `ask` resolves to the chosen deviceId, or null
 * when the student cancels.
 */
export function useDeviceChoice(): { ask: AskDeviceChoice; dialog: ReactNode } {
  const [data, setData] = useState<DeviceLimitData | null>(null);
  const resolver = useRef<((id: string | null) => void) | null>(null);

  const finish = useCallback((id: string | null) => {
    resolver.current?.(id);
    resolver.current = null;
    setData(null);
  }, []);

  const ask = useCallback<AskDeviceChoice>(
    (d) =>
      new Promise<string | null>((resolve) => {
        resolver.current?.(null); // never leave an older question hanging
        resolver.current = resolve;
        setData(d);
      }),
    [],
  );

  const dialog = data ? <DeviceLimitDialog key={JSON.stringify(data.devices)} data={data} onChoose={finish} onCancel={() => finish(null)} /> : null;
  return { ask, dialog };
}
