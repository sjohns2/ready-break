"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

function formatRemaining(ms: number): string {
  if (ms <= 0) return "Locked";
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86_400);
  const hours = Math.floor((sec % 86_400) / 3_600);
  const mins = Math.floor((sec % 3_600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function LockCountdown({
  lockAt,
  isLocked,
}: {
  lockAt: number | null;
  isLocked: boolean;
}) {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const pill =
    "inline-flex items-center gap-1 rounded-full px-3 py-1 font-display text-xs font-semibold";
  if (isLocked) {
    return (
      <span className={`${pill} bg-rose-100 text-rose-600`}>
        <Clock className="h-3 w-3" /> Locked
      </span>
    );
  }
  if (!lockAt) {
    return (
      <span className={`${pill} bg-muted text-muted-foreground`}>
        <Clock className="h-3 w-3" /> Open
      </span>
    );
  }
  const remainingMs = lockAt - now;
  return (
    <span className={`${pill} bg-amber-100 text-amber-700`}>
      <Clock className="h-3 w-3" />
      Locks in {formatRemaining(remainingMs)}
    </span>
  );
}
