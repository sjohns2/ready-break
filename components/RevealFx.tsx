"use client";

// Shared effects for the scoring-reveal surfaces (handoff: Interactions &
// Behavior): the confetti volley and the point count-up. Used by the /reveal
// scorecard (1a) and the dashboard daily recap (1b).

import { useEffect, useState } from "react";

type Particle = {
  left: number;
  size: number;
  round: boolean;
  color: string;
  drift: number;
  dur: number;
  delay: number;
};

const CONFETTI_COLORS = [
  "var(--primary)",
  "var(--secondary)",
  "var(--amber)",
  "var(--foreground)",
  "var(--primary-soft)",
];

function makeParticles(n = 48): Particle[] {
  return Array.from({ length: n }, () => ({
    left: Math.random() * 100,
    size: 6 + Math.random() * 7,
    round: Math.random() < 0.5,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    drift: (Math.random() * 2 - 1) * 130,
    dur: 1.4 + Math.random() * 1.2,
    delay: Math.random() * 0.28,
  }));
}

// `burst` is a counter: each increment fires a fresh volley, cleared after 3s.
export function Confetti({ burst }: { burst: number }) {
  const [parts, setParts] = useState<Particle[]>([]);
  useEffect(() => {
    if (!burst) return;
    setParts(makeParticles());
    const t = setTimeout(() => setParts([]), 3000);
    return () => clearTimeout(t);
  }, [burst]);
  if (!parts.length) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden>
      {parts.map((p, i) => (
        <span
          key={`${burst}-${i}`}
          style={{
            position: "absolute",
            top: 0,
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            background: p.color,
            borderRadius: p.round ? "50%" : 2,
            ["--confetti-drift" as string]: `${p.drift}px`,
            animation: `confetti-fall ${p.dur}s ease-in ${p.delay}s both`,
          }}
        />
      ))}
    </div>
  );
}

// Counts 0 → target at ≈1 pt / 110ms while `active`; resets when inactive.
export function useCountUp(target: number, active: boolean) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    if (!active || target <= 0) return;
    const t = setInterval(() => {
      setN((cur) => {
        if (cur + 1 >= target) clearInterval(t);
        return Math.min(cur + 1, target);
      });
    }, 110);
    return () => clearInterval(t);
  }, [target, active]);
  return n;
}
