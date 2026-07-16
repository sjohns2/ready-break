"use client";

// Read-only archive view of a past (published) huddle, Board style.
// Interactive bits stay off — you can't answer Tuesday's icebreaker on
// Friday.

import { use } from "react";
import Link from "next/link";
import { useQuery } from "convex/react";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { Badge } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { AppScene, Wordmark } from "@/components/board/scene";
import {
  AnnouncementsSection,
  AssignmentsSection,
  NumbersSection,
  QuestionCard,
  TrainingSection,
  weekdayOf,
} from "@/components/HuddleBoard";

export default function HuddleArchivePage({
  params,
}: {
  params: Promise<{ huddleId: string }>;
}) {
  const { huddleId } = use(params);
  const huddle = useQuery(api.huddles.get, { huddleId: huddleId as Id<"huddles"> });

  return (
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "14px 18px 32px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <Wordmark />
          {huddle && <Badge variant="pill">{weekdayOf(huddle.date).slice(0, 3)} {huddle.date.slice(5).replace("-", "/")}</Badge>}
        </div>
        <Link href="/today" style={{ textDecoration: "none" }}>
          <div style={{ font: "var(--text-sub)", color: "var(--text-section)", margin: "10px 0", textDecoration: "underline" }}>
            ← back to today
          </div>
        </Link>
        {huddle === undefined ? (
          <PaperCard><span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>Loading…</span></PaperCard>
        ) : huddle === null ? (
          <PaperCard>
            <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
              This huddle isn&apos;t on the Board.
            </span>
          </PaperCard>
        ) : (
          <>
            <QuestionCard huddle={huddle} live={false} />
            <AnnouncementsSection huddle={huddle} postedBy="your manager" />
            <NumbersSection huddle={huddle} />
            <TrainingSection huddle={huddle} />
            <AssignmentsSection huddle={huddle} />
          </>
        )}
      </main>
    </AppScene>
  );
}
