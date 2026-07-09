"use client";

// Public "scan to join" display page — open it on a screen for coworkers to
// scan, or screenshot it to share in chat. Pulls the live access code from
// settings so it always matches the current code.

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { JoinQRCode } from "../../components/QRCode";

export default function QRPage() {
  const settings = useQuery(api.access.getSettings);
  const code = settings?.accessCode ?? "";

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4 py-10 text-center">
      <div className="font-display text-3xl font-bold text-primary">⚽ Ready? Break!</div>
      <p className="mt-1 text-sm font-semibold text-muted-foreground">
        World Cup Bracket Challenge
      </p>

      <h1 className="mt-7 text-2xl font-semibold tracking-tight">Scan to join 🏆</h1>
      <p className="mt-1 text-sm font-semibold text-muted-foreground">
        Point your camera here, then pick your bracket.
      </p>

      <div className="mt-5">
        <JoinQRCode code={code} />
      </div>

      <p className="mt-6 text-sm font-semibold text-muted-foreground">
        or go to <span className="text-foreground">/join</span> and enter the code
      </p>
      <div className="mt-2 rounded-full bg-accent px-5 py-2 font-display text-xl font-bold tracking-wider text-foreground">
        {code || "…"}
      </div>
    </main>
  );
}
