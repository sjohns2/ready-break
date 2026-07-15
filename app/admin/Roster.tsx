"use client";

// Roster management + the employee PIN-reset queue. Bulk add accepts one
// employee per line: "ID, First, Last" (commas or tabs — paste straight from
// a spreadsheet). Resets re-prompt the manager password and surface the temp
// PIN once, to relay verbally.

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { errorMessage } from "@/lib/errors";

export function Roster({ adminId }: { adminId: Id<"admins"> }) {
  const employees = useQuery(api.admin.listEmployees, { adminId }) ?? [];
  const pending = useQuery(api.admin.pendingPinResets, { adminId }) ?? [];
  const addEmployees = useMutation(api.admin.addEmployees);
  const setActive = useMutation(api.admin.setEmployeeActive);
  const resetPin = useMutation(api.admin.resetEmployeePin);

  const [bulk, setBulk] = useState("");
  // PIN reset confirm state: which employee, the password re-prompt, and the
  // one-time temp PIN result.
  const [resetTarget, setResetTarget] = useState<Id<"employees"> | null>(null);
  const [resetPw, setResetPw] = useState("");
  const [tempPin, setTempPin] = useState<{ name: string; pin: string } | null>(null);

  async function handleBulkAdd(e: React.FormEvent) {
    e.preventDefault();
    const rows = bulk
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const [employeeCode = "", firstName = "", lastName = ""] = line
          .split(/[,\t]/)
          .map((s) => s.trim());
        return { employeeCode, firstName, lastName };
      });
    if (rows.length === 0) {
      toast.error("Paste at least one line: ID, First, Last");
      return;
    }
    try {
      const r = await addEmployees({ adminId, employees: rows });
      toast.success(
        `${r.added.length} added${r.skipped.length ? `, ${r.skipped.length} skipped (blank or already on the roster)` : ""}.`,
      );
      setBulk("");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't add employees."));
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    const target = employees.find((emp) => emp.employeeId === resetTarget);
    try {
      const r = await resetPin({ adminId, password: resetPw, employeeId: resetTarget });
      setTempPin({
        name: target ? `${target.firstName} ${target.lastName}` : "employee",
        pin: r.tempPin,
      });
      setResetTarget(null);
      setResetPw("");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Reset failed."));
    }
  }

  return (
    <div className="space-y-4">
      {tempPin && (
        <Card className="rounded-3xl border-amber/60 bg-amber-tint">
          <CardHeader>
            <CardTitle className="text-base">Temp PIN for {tempPin.name}</CardTitle>
            <CardDescription>
              Shown once — relay it in person. They&apos;ll be forced to pick a new PIN when they sign in.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex items-center gap-3">
            <span className="font-display text-3xl font-bold tracking-widest">{tempPin.pin}</span>
            <Button variant="outline" size="sm" className="rounded-2xl" onClick={() => setTempPin(null)}>
              Done
            </Button>
          </CardContent>
        </Card>
      )}

      {pending.length > 0 && (
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-base">PIN reset requests 🆘</CardTitle>
            <CardDescription>Employees who tapped &quot;Forgot your PIN?&quot;</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {pending.map((p) => (
                <li key={p.employeeId} className="flex items-center justify-between gap-2 text-sm">
                  <span>
                    <span className="font-semibold">{p.firstName} {p.lastName}</span>{" "}
                    <span className="text-muted-foreground">({p.employeeCode})</span>
                  </span>
                  <Button size="sm" variant="outline" className="rounded-2xl" onClick={() => setResetTarget(p.employeeId)}>
                    Issue temp PIN
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {resetTarget && (
        <Card className="rounded-3xl border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">Confirm PIN reset</CardTitle>
            <CardDescription>Re-enter your manager password to issue a temp PIN.</CardDescription>
          </CardHeader>
          <CardContent>
            <form className="flex items-end gap-2" onSubmit={handleReset}>
              <div className="flex-1">
                <Label htmlFor="resetPw">Your password</Label>
                <Input
                  id="resetPw"
                  type="password"
                  value={resetPw}
                  onChange={(e) => setResetPw(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
              <Button type="submit" className="rounded-2xl font-display font-semibold">Reset</Button>
              <Button type="button" variant="ghost" className="rounded-2xl" onClick={() => setResetTarget(null)}>
                Cancel
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle className="text-base">Add employees</CardTitle>
          <CardDescription>One per line: ID, First, Last — safe to re-paste, duplicates are skipped.</CardDescription>
        </CardHeader>
        <CardContent>
          <form className="space-y-2" onSubmit={handleBulkAdd}>
            <textarea
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
              rows={4}
              placeholder={"E1024, Jordan, Lee\nE2210, Sam, Ortiz"}
              className="w-full rounded-2xl border border-input bg-transparent px-3 py-2 font-mono text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            <Button type="submit" className="rounded-2xl font-display font-semibold">Add to roster</Button>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-3xl">
        <CardHeader>
          <CardTitle className="text-base">Roster ({employees.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {employees.length === 0 ? (
            <p className="text-sm text-muted-foreground">No employees yet — add the roster above.</p>
          ) : (
            <ul className="space-y-2">
              {employees.map((emp) => (
                <li key={emp.employeeId} className="flex items-center justify-between gap-2 text-sm">
                  <span className={emp.active ? "" : "opacity-50"}>
                    <span className="font-semibold">{emp.firstName} {emp.lastName}</span>{" "}
                    <span className="text-muted-foreground">({emp.employeeCode})</span>{" "}
                    {emp.claimed ? (
                      <Badge variant="secondary" className="rounded-full text-[10px]">signed up</Badge>
                    ) : (
                      <Badge variant="outline" className="rounded-full text-[10px]">not signed up</Badge>
                    )}
                    {!emp.active && <Badge variant="outline" className="ml-1 rounded-full text-[10px]">inactive</Badge>}
                  </span>
                  <span className="flex shrink-0 gap-1">
                    {emp.claimed && emp.active && (
                      <Button size="sm" variant="ghost" className="rounded-2xl text-xs" onClick={() => setResetTarget(emp.employeeId)}>
                        Reset PIN
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-2xl text-xs"
                      onClick={async () => {
                        try {
                          await setActive({ adminId, employeeId: emp.employeeId, active: !emp.active });
                          toast.success(emp.active ? "Deactivated." : "Reactivated.");
                        } catch (err: unknown) {
                          toast.error(errorMessage(err, "Couldn't update."));
                        }
                      }}
                    >
                      {emp.active ? "Deactivate" : "Reactivate"}
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
