"use client";

import { motion } from "framer-motion";

type Props = {
  picked: number;
  total: number;
  size?: number;
};

// Teal progress ring for the dashboard hero card. Animates its stroke offset
// on mount / when picks change (Framer Motion), matching the 1c handoff:
// r=31, circumference ≈ 194.8, rounded caps, rotated −90° so it fills from top.
export function ProgressRing({ picked, total, size = 74 }: Props) {
  const r = 31;
  const circumference = 2 * Math.PI * r;
  const pct = total > 0 ? Math.min(picked / total, 1) : 0;
  const offset = circumference * (1 - pct);

  return (
    <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 74 74">
        <circle
          cx="37"
          cy="37"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,.12)"
          strokeWidth="7"
        />
        <motion.circle
          cx="37"
          cy="37"
          r={r}
          fill="none"
          className="stroke-secondary"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          transform="rotate(-90 37 37)"
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ type: "spring", stiffness: 90, damping: 18 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <div className="font-display text-[17px] font-bold leading-none text-white">
          {picked}
          <span className="text-[11px] text-white/50">/{total}</span>
        </div>
        <div className="text-[8px] font-bold uppercase tracking-[0.08em] text-white/50">
          picks
        </div>
      </div>
    </div>
  );
}
