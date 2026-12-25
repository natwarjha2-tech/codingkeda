import type { ReactNode } from "react";

/**
 * One heading style for every section of the public website:
 * small eyebrow pill, big title, muted sub-text. Centred by default.
 */
export default function SectionHeading({ eyebrow, title, text, align = "center", light = false, className = "" }: {
  eyebrow?: ReactNode; title: ReactNode; text?: ReactNode; align?: "center" | "left"; light?: boolean; className?: string;
}) {
  const center = align === "center";
  return (
    <div className={`${center ? "mx-auto text-center" : ""} max-w-3xl ${className}`}>
      {eyebrow && (
        <span className={light ? "inline-flex items-center gap-2 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-black uppercase tracking-[0.08em] text-white ring-1 ring-white/30" : "ck-eyebrow"}>
          {eyebrow}
        </span>
      )}
      <h2 className={`mt-4 text-3xl font-black leading-[1.1] md:text-[2.75rem] ${light ? "text-white" : "text-[#1E1B4B]"}`}>{title}</h2>
      {text && <p className={`mt-4 text-lg leading-relaxed ${light ? "text-white/85" : "text-[#5B5F77]"} ${center ? "mx-auto max-w-2xl" : ""}`}>{text}</p>}
    </div>
  );
}
