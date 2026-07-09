"use client";

// PIN-reset queue card (2026-07 spec). Pending forgot-PIN requests plus a
// manual picker for walk-up resets. The temp PIN returned by the mutation is
// shown ONCE in a dialog and never stored.

import { useState } from "react";
import { useMutation } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { errorMessage } from "@/lib/errors";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface PendingReset {
  contestantId: Id<"contestants">;
  firstName: string;
  lastName: string;
  requestedAt: number;
}

export interface ContestantRow {
  contestantId: Id<"contestants">;
  firstName: string;
  lastName: string;
}

function timeAgo(ts: number): string {
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function PinResets({
  adminId,
  pending,
  contestants,
}: {
  adminId: Id<"admins">;
  pending: PendingReset[];
  contestants: ContestantRow[];
}) {
  const resetPlayerPin = useMutation(api.admin.resetPlayerPin);
  const [password, setPassword] = useState("");
  const [manualId, setManualId] = useState("");
  const [busy, setBusy] = useState(false);
  const [issued, setIssued] = useState<{ pin: string; name: string } | null>(null);

  async function doReset(contestantId: Id<"contestants">, name: string) {
    if (!password) {
      toast.error("Enter your admin password first.");
      return;
    }
    setBusy(true);
    try {
      const { tempPin } = await resetPlayerPin({ adminId, password, contestantId });
      setIssued({ pin: tempPin, name });
      setManualId("");
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Reset failed."));
    } finally {
      setBusy(false);
    }
  }

  async function copyPin() {
    if (!issued) return;
    try {
      await navigator.clipboard.writeText(issued.pin);
      toast.success("Temp PIN copied.");
    } catch {
      toast.error("Copy failed — read it aloud instead.");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <Label htmlFor="reset-password">Your admin password</Label>
        <Input
          id="reset-password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>

      {pending.length === 0 ? (
        <p className="text-sm text-muted-foreground">No pending requests. 🎉</p>
      ) : (
        <ul className="space-y-2">
          {pending.map((p) => (
            <li
              key={p.contestantId}
              className="flex items-center justify-between rounded-xl border px-3 py-2"
            >
              <div>
                <div className="text-sm font-semibold">
                  {p.firstName} {p.lastName}
                </div>
                <div className="text-xs text-muted-foreground">
                  asked {timeAgo(p.requestedAt)}
                </div>
              </div>
              <Button
                size="sm"
                disabled={busy}
                onClick={() => doReset(p.contestantId, `${p.firstName} ${p.lastName}`)}
              >
                Reset PIN
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex items-end gap-2 border-t pt-3">
        <div className="flex-1">
          <Label htmlFor="manual-reset">Walk-up reset (no request)</Label>
          <select
            id="manual-reset"
            className="mt-1 flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm"
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
          >
            <option value="">Pick a contestant…</option>
            {contestants.map((c) => (
              <option key={c.contestantId} value={c.contestantId}>
                {c.firstName} {c.lastName}
              </option>
            ))}
          </select>
        </div>
        <Button
          variant="outline"
          disabled={busy || !manualId}
          onClick={() => {
            const c = contestants.find((row) => row.contestantId === manualId);
            if (c) doReset(c.contestantId, `${c.firstName} ${c.lastName}`);
          }}
        >
          Reset PIN
        </Button>
      </div>

      <Dialog open={issued !== null} onOpenChange={(open) => !open && setIssued(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Temp PIN for {issued?.name}</DialogTitle>
            <DialogDescription>
              Shown once — relay it now. They&apos;ll be forced to pick a new
              PIN when they sign in.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2 text-center font-display text-5xl font-bold tracking-[0.3em]">
            {issued?.pin}
          </div>
          <Button onClick={copyPin} className="w-full">
            Copy temp PIN 📋
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
