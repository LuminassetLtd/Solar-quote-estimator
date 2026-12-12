"use client";

import { useEffect, useState } from "react";

const LINES = [
  "Finding your home",
  "Reading the roof slopes",
  "Checking which way they face",
  "Matching panels to your yearly use",
];

export function AnalysingStep() {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      setPhase(LINES.length - 1);
      return;
    }
    const id = window.setInterval(() => {
      setPhase((current) => Math.min(current + 1, LINES.length - 1));
    }, 560);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="rise" aria-live="polite">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-gold-deep">Reading the roof</p>
      <h1 className="mt-3 font-display text-4xl leading-tight text-ink">{LINES[phase]}</h1>
      <ol className="mt-6 space-y-3">
        {LINES.map((line, index) => (
          <li key={line} className={`flex items-center gap-3 text-sm ${index <= phase ? "text-ink" : "text-stone/50"}`}>
            <span className={`h-2.5 w-2.5 rounded-full ${index <= phase ? "bg-gold" : "bg-line"}`} />
            {line}
          </li>
        ))}
      </ol>
      <div className="mt-8 h-1.5 overflow-hidden rounded-full bg-line">
        <div className="pulsebar h-full w-1/3 rounded-full bg-gold" />
      </div>
    </div>
  );
}
