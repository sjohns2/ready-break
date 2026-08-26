"use client";

// Roster management + the employee PIN-reset queue, Board style. Bulk add
// accepts one employee per line: "ID, First, Last" (commas or tabs — paste
// straight from a spreadsheet). Resets re-prompt the manager password and
// surface the temp PIN once, to relay verbally.

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel, TextArea, TextField } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { errorMessage } from "@/lib/errors";

export function Roster({ adminId }: { adminId: Id<"admins"> }) {
  const employees = useQuery(api.admin.listEmployees, { adminId }) ?? [];
  const pending = useQuery(api.admin.pendingPinResets, { adminId }) ?? [];
  const addEmployees = useMutation(api.admin.addEmployees);
  const setActive = useMutation(api.admin.setEmployeeActive);
  const resetPin = useMutation(api.admin.resetEmployeePin);

  const [bulk, setBulk] = useState("");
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
        const [employeeCode = "", firstName = "", lastName = ""] = line.split(/[,\t]/).map((s) => s.trim());
        return { employeeCode, firstName, lastName };
      });
    if (rows.length === 0) {
      toast.error("Paste at least one line: ID, First, Last");
      return;
    }
    try {
      const r = await addEmployees({ adminId, employees: rows });
      toast.success(`${r.added.length} added${r.skipped.length ? `, ${r.skipped.length} skipped (blank or already on the roster)` : ""}.`);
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
      setTempPin({ name: target ? `${target.firstName} ${target.lastName}` : "employee", pin: r.tempPin });
      setResetTarget(null);
      setResetPw("");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Reset failed."));
    }
  }

  return (
    <>
      {tempPin && (
        <PaperCard style={{ background: "var(--slab-feature-bg)", color: "var(--slab-feature-title)" }}>
          <SectionLabel on="paper" style={{ color: "var(--slab-feature-title)" }}>TEMP PIN — {tempPin.name.toUpperCase()}</SectionLabel>
          <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 8 }}>
            <span style={{ font: "800 34px var(--font-display)", letterSpacing: "0.2em" }}>{tempPin.pin}</span>
            <span style={{ font: "var(--text-sub)", color: "var(--slab-feature-sub)", flex: 1 }}>
              shown once — relay it in person. They pick a new PIN at sign-in.
            </span>
            <BoardButton variant="feature" size="sm" onClick={() => setTempPin(null)}>DONE</BoardButton>
          </div>
        </PaperCard>
      )}

      {pending.length > 0 && (
        <PaperCard>
          <SectionLabel on="question">PIN RESCUE QUEUE 🆘</SectionLabel>
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
            {pending.map((p) => (
              <div key={p.employeeId} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ font: "var(--text-title)", flex: 1 }}>
                  {p.firstName} {p.lastName} <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>({p.employeeCode})</span>
                </span>
                <BoardButton variant="paper" size="sm" onClick={() => setResetTarget(p.employeeId)}>ISSUE TEMP PIN</BoardButton>
              </div>
            ))}
          </div>
        </PaperCard>
      )}

      {resetTarget && (
        <PaperCard>
          <SectionLabel on="question">CONFIRM RESET</SectionLabel>
          <form style={{ display: "flex", gap: 8, marginTop: 10 }} onSubmit={handleReset}>
            <TextField placeholder="Your manager password" type="password" value={resetPw} onChange={setResetPw} required />
            <BoardButton type="submit" size="sm">RESET</BoardButton>
            <BoardButton variant="paper" size="sm" onClick={() => setResetTarget(null)}>CANCEL</BoardButton>
          </form>
        </PaperCard>
      )}

      <PaperCard>
        <SectionLabel on="question">ADD EMPLOYEES</SectionLabel>
        <form style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }} onSubmit={handleBulkAdd}>
          <TextArea
            rows={4}
            placeholder={"one per line: ID, First, Last\nE1024, Jordan, Lee\nE2210, Sam, Ortiz"}
            value={bulk}
            onChange={setBulk}
            style={{ fontFamily: "ui-monospace, monospace", fontSize: 13 }}
          />
          <BoardButton type="submit" size="sm" style={{ alignSelf: "flex-start" }}>ADD TO ROSTER</BoardButton>
        </form>
      </PaperCard>

      <PaperCard>
        <SectionLabel on="question">ROSTER ({employees.length})</SectionLabel>
        <div style={{ display: "flex", flexDirection: "column", marginTop: 8 }}>
          {employees.map((emp, i) => (
            <div key={emp.employeeId} style={{
              display: "flex", alignItems: "center", gap: 8, padding: "8px 0", flexWrap: "wrap",
              borderTop: i === 0 ? "none" : "var(--border-chip)",
              opacity: emp.active ? 1 : 0.55,
            }}>
              <span style={{ font: "var(--text-title)", flex: 1, minWidth: 140 }}>
                {emp.firstName} {emp.lastName}{" "}
                <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>({emp.employeeCode})</span>
              </span>
              <Badge variant={emp.claimed ? "live" : "chip"}>{emp.claimed ? "signed up" : "not yet"}</Badge>
              {!emp.active && <Badge variant="chip">inactive</Badge>}
              {emp.claimed && emp.active && (
                <BoardButton variant="paper" size="sm" onClick={() => setResetTarget(emp.employeeId)}>RESET PIN</BoardButton>
              )}
              <BoardButton
                variant="paper"
                size="sm"
                onClick={() =>
                  void setActive({ adminId, employeeId: emp.employeeId, active: !emp.active })
                    .then(() => toast.success(emp.active ? "Deactivated." : "Reactivated."))
                    .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't update.")))
                }
              >
                {emp.active ? "DEACTIVATE" : "REACTIVATE"}
              </BoardButton>
            </div>
          ))}
          {employees.length === 0 && (
            <span style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 6 }}>
              No employees yet — paste the roster above.
            </span>
          )}
        </div>
      </PaperCard>
    </>
  );
}
