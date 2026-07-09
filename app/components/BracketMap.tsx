"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

type Props = { contestantId: Id<"contestants">; contestantName: string };

const ROUND_LABELS = ["R32", "R16", "QF", "SF", "F", "BM"] as const;

const SLOTS_BY_ROUND: Record<(typeof ROUND_LABELS)[number], number> = {
  R32: 16,
  R16: 8,
  QF: 4,
  SF: 2,
  F: 1,
  BM: 1,
};

export function BracketMap({ contestantId, contestantName }: Props) {
  const picks = useQuery(api.picks.getPicks, { contestantId }) ?? [];
  const results = useQuery(api.admin.allResults) ?? [];

  const pickBySlot = new Map<string, { winner?: string; result?: string }>();
  for (const p of picks) {
    pickBySlot.set(p.slot, { winner: p.winner, result: p.result });
  }
  const resultBySlot = new Map<string, { winner?: string }>();
  for (const r of results) {
    if (r.winner) resultBySlot.set(r.slot, { winner: r.winner });
  }

  return (
    <div className="space-y-3">
      <header>
        <h2 className="text-base font-bold">{contestantName}&apos;s bracket map</h2>
        <p className="text-xs text-muted-foreground">
          All your predicted winners in one glance. Filled as you save picks.
        </p>
      </header>
      <div className="space-y-3">
        {ROUND_LABELS.map((round) => (
          <Card key={round} className="rounded-3xl">
            <CardContent className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-display text-[11px] font-bold uppercase tracking-widest text-primary">
                  {round}
                </span>
                <Badge variant="secondary" className="text-[10px]">
                  {round === "R32"
                    ? "tutorial"
                    : round === "BM"
                      ? "3rd place"
                      : `${SLOTS_BY_ROUND[round]} slot${SLOTS_BY_ROUND[round] > 1 ? "s" : ""}`}
                </Badge>
              </div>
              <ul className="space-y-1 text-sm">
                {Array.from({ length: SLOTS_BY_ROUND[round] }, (_, i) => {
                  const id = round === "BM" ? "BM" : `${round}-${i + 1}`;
                  const pick = pickBySlot.get(id);
                  const result = resultBySlot.get(id);
                  const correct = pick?.winner && result && pick.winner === result.winner;
                  const live = !!result?.winner;
                  return (
                    <li key={id} className="flex items-center gap-2">
                      <span className="w-14 font-mono text-[11px] text-muted-foreground">
                        {id}
                      </span>
                      <span
                        className={
                          !pick
                            ? "flex-1 truncate font-semibold text-muted-foreground"
                            : correct
                              ? "flex-1 truncate font-semibold text-emerald-600"
                              : live
                                ? "flex-1 truncate font-semibold text-rose-600"
                                : "flex-1 truncate font-semibold text-foreground"
                        }
                      >
                        {pick?.winner ?? <em className="font-normal text-muted-foreground">— pick —</em>}
                      </span>
                      {pick?.result && (
                        <span className="rounded-full bg-secondary/15 px-2 text-[10px] font-bold uppercase tracking-wide text-secondary">
                          {pick.result}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
