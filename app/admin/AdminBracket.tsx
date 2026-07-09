"use client";

// Admin bracket board — the match-entry surface for /admin, laid out like a
// real World Cup wall chart. Two wings (R16 → QF → SF) converge on the Final
// and Bronze match in the center. Every match is a tappable node that opens
// the MatchEditor dialog for seeding teams and recording results.
//
// R32 is the non-scored tutorial round and doesn't feed the bracket (the
// admin seeds R16 manually), so it renders as a flat grid below the chart.

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Doc, Id } from "../../convex/_generated/dataModel";
import { slotById } from "../../convex/lib/bracket";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

type ResultDoc = Doc<"results">;
type ResultType = "FT" | "AET" | "PK";

const LEFT_R16 = ["R16-1", "R16-2", "R16-3", "R16-4"];
const LEFT_QF = ["QF-1", "QF-2"];
const RIGHT_R16 = ["R16-5", "R16-6", "R16-7", "R16-8"];
const RIGHT_QF = ["QF-3", "QF-4"];
const R32_SLOTS = Array.from({ length: 16 }, (_, i) => `R32-${i + 1}`);

// Wing columns share one fixed height so justify-around puts match centers at
// exactly (2i+1)/2n of the column — which is what the connector SVGs assume.
const WING_H = "h-[540px]";

function scoreLabel(row: ResultDoc): string | null {
  if (!row.winner) return null;
  if (row.winnerGoals == null || row.loserGoals == null) return "✓";
  const base = `${row.winnerGoals}–${row.loserGoals}`;
  if (row.result === "PK") return `${base} · ${row.pkWinner ?? 0}–${row.pkLoser ?? 0}p`;
  if (row.result === "AET") return `${base} aet`;
  return base;
}

function TeamLine({ name, isWinner }: { name?: string; isWinner: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-1 leading-tight">
      <span
        className={
          isWinner
            ? "truncate text-[13px] font-bold text-emerald-600"
            : name
              ? "truncate text-[13px] font-semibold"
              : "truncate text-[13px] font-normal italic text-muted-foreground"
        }
      >
        {name ?? "TBD"}
      </span>
      {isWinner && <span className="text-[10px] text-emerald-600">✓</span>}
    </div>
  );
}

function MatchNode({
  row,
  slot,
  onEdit,
  big = false,
}: {
  row: ResultDoc | undefined;
  slot: string;
  onEdit: (slot: string) => void;
  big?: boolean;
}) {
  const hasTeams = Boolean(row?.teamA && row?.teamB);
  const decided = Boolean(row?.winner);
  const score = row ? scoreLabel(row) : null;
  // Border color doubles as a status cue: green = done, amber = ready to
  // record, dashed peach = still waiting on teams.
  const border = decided
    ? "border-emerald-300"
    : hasTeams
      ? "border-amber-300"
      : "border-dashed";
  return (
    <button
      type="button"
      onClick={() => onEdit(slot)}
      className={`w-full ${big ? "h-[88px]" : "h-[72px]"} rounded-2xl border-2 ${border} bg-card px-2.5 py-1.5 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-md`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="font-mono text-[10px] text-muted-foreground">{slot}</span>
        {score && (
          <span className="truncate text-[10px] font-bold text-emerald-600">{score}</span>
        )}
      </div>
      <TeamLine name={row?.teamA} isWinner={decided && row?.winner === row?.teamA} />
      <TeamLine name={row?.teamB} isWinner={decided && row?.winner === row?.teamB} />
    </button>
  );
}

// One ⊃-shaped connector joining a pair of matches to the match they feed.
// Drawn in a 0–100 viewBox and stretched to the column, so the elbow ends at
// 25% / 75% — the pair's centers under justify-around.
function Link({ flip }: { flip: boolean }) {
  return (
    <svg
      viewBox="0 0 24 100"
      preserveAspectRatio="none"
      className={`h-full w-6 text-border ${flip ? "-scale-x-100" : ""}`}
      aria-hidden
    >
      <path
        d="M0 25 H12 V75 H0 M12 50 H24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}

function LinkCol({ count, flip }: { count: number; flip: boolean }) {
  return (
    <div className="flex h-full w-6 shrink-0 flex-col">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="min-h-0 flex-1">
          <Link flip={flip} />
        </div>
      ))}
    </div>
  );
}

function NodeCol({
  slots,
  bySlot,
  onEdit,
}: {
  slots: string[];
  bySlot: Map<string, ResultDoc>;
  onEdit: (slot: string) => void;
}) {
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col justify-around">
      {slots.map((s) => (
        <MatchNode key={s} slot={s} row={bySlot.get(s)} onEdit={onEdit} />
      ))}
    </div>
  );
}

function Wing({
  side,
  bySlot,
  onEdit,
}: {
  side: "left" | "right";
  bySlot: Map<string, ResultDoc>;
  onEdit: (slot: string) => void;
}) {
  const flip = side === "right";
  const cols = [
    <NodeCol key="r16" slots={flip ? RIGHT_R16 : LEFT_R16} bySlot={bySlot} onEdit={onEdit} />,
    <LinkCol key="c1" count={2} flip={flip} />,
    <NodeCol key="qf" slots={flip ? RIGHT_QF : LEFT_QF} bySlot={bySlot} onEdit={onEdit} />,
    <LinkCol key="c2" count={1} flip={flip} />,
    <NodeCol key="sf" slots={[flip ? "SF-2" : "SF-1"]} bySlot={bySlot} onEdit={onEdit} />,
  ];
  if (flip) cols.reverse();
  return <div className={`flex ${WING_H} min-w-0 flex-1 gap-1`}>{cols}</div>;
}

function WingHeader({ side }: { side: "left" | "right" }) {
  const labels = side === "left" ? ["R16", "QF", "SF"] : ["SF", "QF", "R16"];
  return (
    <div className="flex min-w-0 flex-1 gap-1">
      {labels.map((l, i) => (
        <div key={l} className={i > 0 ? "flex min-w-0 flex-1 items-center" : "min-w-0 flex-1"}>
          {i > 0 && <div className="w-6 shrink-0" />}
          <div className="min-w-0 flex-1 text-center font-display text-[11px] font-bold uppercase tracking-widest text-primary">
            {l}
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminBracket({
  adminId,
  results,
}: {
  adminId: Id<"admins">;
  results: ResultDoc[];
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const bySlot = new Map(results.map((r) => [r.slot, r]));

  return (
    <div className="space-y-8">
      {/* ── Knockout wall chart: R16 → QF → SF → Final ── */}
      <section className="space-y-2">
        <header className="flex items-baseline justify-between">
          <h2 className="text-lg font-semibold tracking-tight">Knockout bracket</h2>
          <p className="text-xs text-muted-foreground">
            Tap any match to seed teams or record a result. Winners auto-advance.
          </p>
        </header>
        <div className="overflow-x-auto rounded-3xl border bg-muted/30 p-4">
          <div className="min-w-[1060px] space-y-2">
            <div className="flex items-center gap-2">
              <WingHeader side="left" />
              <div className="w-44 shrink-0 text-center font-display text-[11px] font-bold uppercase tracking-widest text-primary">
                Final
              </div>
              <WingHeader side="right" />
            </div>
            <div className="flex items-stretch gap-2">
              <Wing side="left" bySlot={bySlot} onEdit={setEditing} />
              <div className={`flex ${WING_H} w-44 shrink-0 flex-col justify-center gap-5 px-1`}>
                <div className="space-y-1">
                  <div className="text-center text-xl" aria-hidden>🏆</div>
                  <MatchNode slot="F" row={bySlot.get("F")} onEdit={setEditing} big />
                </div>
                <div className="space-y-1">
                  <div className="text-center text-base" aria-hidden>🥉</div>
                  <MatchNode slot="BM" row={bySlot.get("BM")} onEdit={setEditing} />
                </div>
              </div>
              <Wing side="right" bySlot={bySlot} onEdit={setEditing} />
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded border-2 border-dashed" /> awaiting teams
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded border-2 border-amber-300" /> ready to record
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded border-2 border-emerald-300" /> result in
          </span>
        </div>
      </section>

      {/* ── R32 tutorial grid — disconnected from the chart on purpose ── */}
      <section className="space-y-2">
        <header className="flex items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold tracking-tight">
            Round of 32 <Badge variant="secondary" className="ml-1 align-middle text-[10px]">tutorial</Badge>
          </h2>
          <p className="text-xs text-muted-foreground">
            Practice round — results don&apos;t feed the R16. Seed those manually above.
          </p>
        </header>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {R32_SLOTS.map((s) => (
            <MatchNode key={s} slot={s} row={bySlot.get(s)} onEdit={setEditing} />
          ))}
        </div>
      </section>

      {editing && (
        <MatchEditor
          slot={editing}
          row={bySlot.get(editing)}
          adminId={adminId}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

// ── Match editor dialog: seed teams + record the result for one slot ──

function MatchEditor({
  slot,
  row,
  adminId,
  onClose,
}: {
  slot: string;
  row: ResultDoc | undefined;
  adminId: Id<"admins">;
  onClose: () => void;
}) {
  const seedTeams = useMutation(api.admin.seedTeams);
  const setResult = useMutation(api.admin.setResult);
  const clearResult = useMutation(api.admin.clearResult);
  const def = slotById(slot);

  const [teamA, setTeamA] = useState(row?.teamA ?? "");
  const [teamB, setTeamB] = useState(row?.teamB ?? "");
  const [winner, setWinner] = useState(row?.winner ?? "");
  const [result, setResultType] = useState<ResultType>((row?.result ?? "FT") as ResultType);
  const [wg, setWg] = useState(row?.winnerGoals?.toString() ?? "");
  const [lg, setLg] = useState(row?.loserGoals?.toString() ?? "");
  const [pw, setPw] = useState(row?.pkWinner?.toString() ?? "");
  const [pl, setPl] = useState(row?.pkLoser?.toString() ?? "");
  const [busy, setBusy] = useState(false);
  const [clearTeamsToo, setClearTeamsToo] = useState(false);

  const savedTeams = [row?.teamA, row?.teamB].filter((t): t is string => Boolean(t));
  const autoFilled = !slot.startsWith("R32") && !slot.startsWith("R16");

  async function saveTeams() {
    setBusy(true);
    try {
      await seedTeams({ adminId, matchups: [{ slot, teamA: teamA.trim(), teamB: teamB.trim() }] });
      toast.success(`${slot} teams saved.`);
    } catch (e) {
      toast.error(errorMessage(e, "Failed to save teams."));
    } finally {
      setBusy(false);
    }
  }

  async function saveResult() {
    setBusy(true);
    try {
      await setResult({
        adminId,
        slot,
        winner,
        result,
        winnerGoals: parseInt(wg || "0", 10),
        loserGoals: parseInt(lg || "0", 10),
        ...(result === "PK"
          ? { pkWinner: parseInt(pw || "0", 10), pkLoser: parseInt(pl || "0", 10) }
          : {}),
      });
      toast.success(`${slot} result saved.`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Failed to save result."));
    } finally {
      setBusy(false);
    }
  }

  async function doClear(clearTeams: boolean) {
    setBusy(true);
    try {
      await clearResult({ adminId, slot, ...(clearTeams ? { clearTeams: true } : {}) });
      toast.success(row?.winner ? `${slot} result cleared.` : `${slot} teams cleared.`);
      onClose();
    } catch (e) {
      toast.error(errorMessage(e, "Failed to clear."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-3xl sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display">{def?.label ?? slot}</DialogTitle>
          <DialogDescription>
            {def?.feeds && <>Winner advances to <strong>{def.feeds}</strong>. </>}
            {def?.loserFeeds && <>Loser drops to <strong>{def.loserFeeds}</strong>. </>}
            {slot.startsWith("R32") && "Tutorial round — the result is for reference only."}
          </DialogDescription>
        </DialogHeader>

        {/* Teams */}
        <div className="space-y-2">
          <div className="flex items-baseline justify-between">
            <Label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
              Teams
            </Label>
            {autoFilled && (
              <span className="text-[10px] text-muted-foreground">
                auto-filled from results — edit only to correct
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Input value={teamA} onChange={(e) => setTeamA(e.target.value)} placeholder="Team A" />
            <span className="text-xs text-muted-foreground">vs</span>
            <Input value={teamB} onChange={(e) => setTeamB(e.target.value)} placeholder="Team B" />
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-full"
            disabled={busy || !teamA.trim() || !teamB.trim()}
            onClick={saveTeams}
          >
            Save teams
          </Button>
        </div>

        {/* Result */}
        <div className="space-y-2 border-t pt-3">
          <Label className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
            Result
          </Label>
          {savedTeams.length < 2 ? (
            <p className="rounded-xl border border-dashed px-3 py-2 text-xs text-muted-foreground">
              Save both teams first, then record the result here.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                {savedTeams.map((t) => (
                  <Button
                    key={t}
                    type="button"
                    size="sm"
                    variant={winner === t ? "default" : "outline"}
                    onClick={() => setWinner(t)}
                  >
                    {t}
                  </Button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                {(["FT", "AET", "PK"] as const).map((m) => (
                  <Button
                    key={m}
                    type="button"
                    size="sm"
                    variant={result === m ? "secondary" : "outline"}
                    onClick={() => setResultType(m)}
                  >
                    {m}
                  </Button>
                ))}
                <Input value={wg} onChange={(e) => setWg(e.target.value)} placeholder="W" inputMode="numeric" className="w-14 text-center" />
                <Input value={lg} onChange={(e) => setLg(e.target.value)} placeholder="L" inputMode="numeric" className="w-14 text-center" />
              </div>
              {result === "PK" && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Penalties</span>
                  <Input value={pw} onChange={(e) => setPw(e.target.value)} placeholder="pkW" inputMode="numeric" className="w-14 text-center" />
                  <Input value={pl} onChange={(e) => setPl(e.target.value)} placeholder="pkL" inputMode="numeric" className="w-14 text-center" />
                </div>
              )}
              <Button type="button" className="w-full" disabled={busy || !winner} onClick={saveResult}>
                Save result
              </Button>
            </>
          )}
        </div>

        {/* Clear — a recorded result offers the full clear (with optional
            team blanking); teams alone still get an escape hatch back to TBD,
            since Save teams can only overwrite them. */}
        {row?.winner ? (
          <div className="space-y-2 border-t pt-3">
            <Label className="text-xs font-bold uppercase tracking-wide text-destructive">
              Clear result
            </Label>
            <p className="text-xs text-muted-foreground">
              Removes the recorded result
              {def?.feeds && <> and pulls the winner back out of <strong>{def.feeds}</strong></>}
              {def?.loserFeeds && <> (and the loser out of <strong>{def.loserFeeds}</strong>)</>}.
            </p>
            <div className="flex items-center justify-between">
              <Label htmlFor="clear-teams-too" className="text-xs font-normal">
                Also clear this match&apos;s teams (back to TBD)
              </Label>
              <Switch id="clear-teams-too" checked={clearTeamsToo} onCheckedChange={setClearTeamsToo} />
            </div>
            <Button
              type="button"
              variant="destructive"
              className="w-full"
              disabled={busy}
              onClick={() => doClear(clearTeamsToo)}
            >
              Clear result
            </Button>
          </div>
        ) : (
          (row?.teamA || row?.teamB) && (
            <div className="space-y-2 border-t pt-3">
              <Label className="text-xs font-bold uppercase tracking-wide text-destructive">
                Clear teams
              </Label>
              <p className="text-xs text-muted-foreground">
                Blanks this match&apos;s teams back to <em>TBD</em>.
              </p>
              <Button
                type="button"
                variant="destructive"
                className="w-full"
                disabled={busy}
                onClick={() => doClear(true)}
              >
                Clear teams
              </Button>
            </div>
          )
        )}
      </DialogContent>
    </Dialog>
  );
}
