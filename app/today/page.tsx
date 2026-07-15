"use client";

// The employee home: today's huddle (fully interactive) plus the recent
// archive for anyone who missed a day. "Today" is the phone's local date —
// the store's timezone, not the server's.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { HuddleSections } from "@/components/HuddleSections";
import { localDateString, SECTION_EMOJI } from "../../convex/lib/huddle";

function formatDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

export default function TodayPage() {
  const router = useRouter();
  const [employeeId, setEmployeeId] = useState<Id<"employees"> | null>(null);
  const [today, setToday] = useState<string | null>(null);
  useEffect(() => {
    const id = localStorage.getItem("employeeId") as Id<"employees"> | null;
    if (!id) {
      router.replace("/");
      return;
    }
    setEmployeeId(id);
    setToday(localDateString(new Date()));
  }, [router]);

  const employee = useQuery(
    api.access.getEmployee,
    employeeId ? { employeeId } : "skip",
  );
  const huddle = useQuery(api.huddles.getForDate, today ? { date: today } : "skip");
  const archive = useQuery(
    api.huddles.listPublished,
    today ? { until: today } : "skip",
  );

  // Stale/removed session → back to sign-in.
  useEffect(() => {
    if (employeeId && employee === null) {
      localStorage.removeItem("employeeId");
      router.replace("/");
    }
  }, [employee, employeeId, router]);

  if (!employeeId || !today || employee === undefined) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </main>
    );
  }
  if (!employee) return null;

  const pastHuddles = (archive ?? []).filter((h) => h.date !== today);

  return (
    <main className="mx-auto max-w-md px-4 py-6 pb-24">
      <header className="mb-4 flex items-start justify-between">
        <div>
          <div className="font-display text-2xl font-bold text-primary">🏈 Ready? Break!</div>
          <p className="text-sm font-semibold text-muted-foreground">
            Hey {employee.firstName} — {formatDate(today)}
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="rounded-2xl text-xs"
          onClick={() => {
            localStorage.removeItem("employeeId");
            router.replace("/");
          }}
        >
          Sign out
        </Button>
      </header>

      {huddle === undefined ? (
        <p className="text-sm text-muted-foreground">Loading today&apos;s huddle…</p>
      ) : huddle ? (
        <HuddleSections huddle={huddle} employee={employee} />
      ) : (
        <Card className="rounded-3xl">
          <CardContent className="py-8 text-center">
            <p className="text-3xl">🕗</p>
            <p className="mt-2 font-display font-semibold">No huddle posted for today yet.</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Check back after the morning meeting — or catch up on a past huddle below.
            </p>
          </CardContent>
        </Card>
      )}

      {pastHuddles.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-2 font-display text-lg font-semibold">Missed a day? 📚</h2>
          <ul className="space-y-2">
            {pastHuddles.map((h) => (
              <li key={h.huddleId}>
                <Link
                  href={`/huddle/${h.huddleId}`}
                  className="block rounded-2xl border border-border bg-card p-3 shadow-[var(--shadow-card)] transition-colors hover:bg-accent"
                >
                  <span className="font-display text-sm font-semibold">{formatDate(h.date)}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {[
                      h.icebreakerQuestion ? `${SECTION_EMOJI.icebreaker} icebreaker` : null,
                      h.announcementCount > 0 ? `${SECTION_EMOJI.announcements} ${h.announcementCount} announcement${h.announcementCount > 1 ? "s" : ""}` : null,
                      h.trainingTitle ? `${SECTION_EMOJI.training} ${h.trainingTitle}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "Huddle notes"}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
