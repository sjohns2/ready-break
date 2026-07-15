"use client";

// Read-only archive view of a past (published) huddle. Interactive bits stay
// off — you can't answer Tuesday's icebreaker on Friday.

import { use } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { HuddleSections } from "@/components/HuddleSections";

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export default function HuddleArchivePage({
  params,
}: {
  params: Promise<{ huddleId: string }>;
}) {
  const { huddleId } = use(params);
  const huddle = useQuery(api.huddles.get, { huddleId: huddleId as Id<"huddles"> });

  return (
    <main className="mx-auto max-w-md px-4 py-6 pb-24">
      <header className="mb-4">
        <Button asChild variant="ghost" size="sm" className="-ml-2 rounded-2xl text-xs">
          <Link href="/today">← Back to today</Link>
        </Button>
        <div className="mt-1 font-display text-2xl font-bold text-primary">🏈 Ready? Break!</div>
        {huddle && (
          <p className="text-sm font-semibold text-muted-foreground">{formatDate(huddle.date)}</p>
        )}
      </header>
      {huddle === undefined ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : huddle === null ? (
        <p className="text-sm text-muted-foreground">
          This huddle isn&apos;t available. <Link className="underline" href="/today">Back to today</Link>.
        </p>
      ) : (
        <HuddleSections huddle={huddle} />
      )}
    </main>
  );
}
