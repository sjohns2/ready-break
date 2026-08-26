"use client";

// Sign-in, Board style: wordmark on the scene, one paper piece with two
// chip-tabs (returning sign-in / first-time claim). The verbatim
// ALREADY_CLAIMED / NOT_CLAIMED tokens flip between tabs; a manager-issued
// temp PIN (mustChangePin) forces a new PIN before the session persists.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../convex/_generated/api";
import type { Id } from "../convex/_generated/dataModel";
import { BoardButton, SectionLabel, TextField } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";
import { AppScene, Wordmark } from "@/components/board/scene";
import { errorMessage } from "@/lib/errors";

type Mode = "signin" | "claim";

export default function SignInPage() {
  const router = useRouter();

  const claim = useMutation(api.access.claim);
  const signIn = useMutation(api.access.signIn);
  const requestPinReset = useMutation(api.access.requestPinReset);
  const changePin = useMutation(api.access.changePin);

  // An existing valid session skips the form entirely.
  const [storedId, setStoredId] = useState<Id<"employees"> | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setStoredId((localStorage.getItem("employeeId") as Id<"employees"> | null) ?? null);
    setHydrated(true);
  }, []);
  const existing = useQuery(api.access.getEmployee, storedId ? { employeeId: storedId } : "skip");
  useEffect(() => {
    if (existing && existing.active) router.replace("/today");
    if (storedId && existing === null) localStorage.removeItem("employeeId");
  }, [existing, storedId, router]);

  const [mode, setMode] = useState<Mode>("signin");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [employeeCode, setEmployeeCode] = useState("");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  // Temp-PIN flow: id held in memory only until the new PIN is saved.
  const [pendingChange, setPendingChange] = useState<Id<"employees"> | null>(null);
  const [newPin, setNewPin] = useState("");
  const [newPin2, setNewPin2] = useState("");
  const [busy, setBusy] = useState(false);

  const digits = (v: string) => v.replace(/\D/g, "").slice(0, 4);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!employeeCode.trim() || pin.length !== 4) {
      toast.error("Employee ID and your 4-digit PIN are required.");
      return;
    }
    if (mode === "claim" && pin !== confirmPin) {
      toast.error("PINs don't match.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "claim") {
        const r = await claim({ employeeCode, pin });
        localStorage.setItem("employeeId", r.employeeId);
        toast.success(`Welcome to the Board, ${r.firstName}! 🎉`);
        router.push("/today");
      } else {
        const r = await signIn({ employeeCode, pin });
        if (r.mustChangePin) {
          setPendingChange(r.employeeId);
          toast.message("Temp PIN accepted — choose your new PIN.");
          return;
        }
        localStorage.setItem("employeeId", r.employeeId);
        toast.success(`Welcome back, ${r.firstName}!`);
        router.push("/today");
      }
    } catch (err: unknown) {
      const msg = errorMessage(err, "Something went wrong.");
      if (msg === "ALREADY_CLAIMED") {
        setMode("signin");
        toast.message("That ID already has a PIN — sign in instead.");
      } else if (msg === "NOT_CLAIMED") {
        setMode("claim");
        toast.message("First time here — choose a PIN to set up your ID.");
      } else {
        toast.error(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    if (!employeeCode.trim()) {
      toast.error("Enter your employee ID.");
      return;
    }
    try {
      await requestPinReset({ employeeCode });
      toast.success("Request sent — a manager will hand you a temp PIN.");
      setForgotOpen(false);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Something went wrong."));
    }
  }

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingChange) return;
    if (newPin.length !== 4) {
      toast.error("Your new PIN must be 4 digits.");
      return;
    }
    if (newPin !== newPin2) {
      toast.error("PINs don't match.");
      return;
    }
    try {
      await changePin({ employeeId: pendingChange, currentPin: pin, newPin });
      localStorage.setItem("employeeId", pendingChange);
      toast.success("PIN updated — you're in!");
      router.push("/today");
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Something went wrong."));
    }
  }

  const tab = (id: Mode, label: string) => (
    <button
      type="button"
      onClick={() => { setMode(id); setForgotOpen(false); }}
      aria-pressed={mode === id}
      style={{
        font: "var(--text-badge)", fontFamily: "var(--font-display)", textTransform: "uppercase", cursor: "pointer",
        padding: "7px 13px", borderRadius: "var(--radius-pill)",
        background: mode === id ? "var(--paper)" : "rgba(255,255,255,0.1)",
        color: mode === id ? "var(--ink-on-paper)" : "var(--text-on-scene)",
        border: mode === id ? "var(--border-chip)" : "1.5px solid rgba(255,255,255,0.3)",
      }}
    >
      {label}
    </button>
  );

  const field = (id: string, label: string, node: React.ReactNode) => (
    <div>
      <label htmlFor={id} style={{ display: "block", font: "var(--text-badge)", textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--text-muted)", marginBottom: 5 }}>
        {label}
      </label>
      {node}
    </div>
  );

  const shell = (children: React.ReactNode) => (
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "0 18px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 6 }}>
          <Wordmark />
        </div>
        <h1 className="sr-only">Ready? Break! sign-in</h1>
        <div style={{ textAlign: "center", font: "var(--text-sub)", color: "var(--text-section)", marginBottom: 18 }}>
          your daily huddle, on your phone
        </div>
        {children}
      </main>
    </AppScene>
  );

  if (!hydrated || (storedId && existing === undefined)) {
    return shell(
      <PaperCard style={{ textAlign: "center" }}>
        <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>Loading…</span>
      </PaperCard>,
    );
  }

  if (pendingChange) {
    return shell(
      <PaperCard>
        <SectionLabel on="question" style={{ fontSize: 11 }}>NEW PIN TIME 🔐</SectionLabel>
        <div style={{ font: "var(--text-question)", fontSize: 19, marginTop: 8 }}>
          Temp PIN worked. Pick your real one.
        </div>
        <form style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }} onSubmit={handleChangePin}>
          {field("newPin", "New 4-digit PIN",
            <TextField id="newPin" type="password" inputMode="numeric" maxLength={4} value={newPin} onChange={(v) => setNewPin(digits(v))} required />)}
          {field("newPin2", "Confirm it",
            <TextField id="newPin2" type="password" inputMode="numeric" maxLength={4} value={newPin2} onChange={(v) => setNewPin2(digits(v))} required />)}
          <BoardButton type="submit">SAVE &amp; GO</BoardButton>
        </form>
      </PaperCard>,
    );
  }

  return shell(
    <>
      <div style={{ display: "flex", gap: 6, justifyContent: "center", marginBottom: 12 }}>
        {tab("signin", "Sign in 👋")}
        {tab("claim", "First time here ✨")}
      </div>
      <PaperCard>
        {mode === "signin" && forgotOpen ? (
          <>
            <SectionLabel on="question" style={{ fontSize: 11 }}>PIN RESCUE 🆘</SectionLabel>
            <form style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }} onSubmit={handleForgot}>
              <div style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>
                Enter your employee ID and we&apos;ll flag it for a manager. They&apos;ll hand you a temp PIN.
              </div>
              {field("code", "Employee ID",
                <TextField id="code" name="employeeCode" autoComplete="off" spellCheck={false} autoCapitalize="characters" value={employeeCode} onChange={setEmployeeCode} required />)}
              <BoardButton type="submit">SEND</BoardButton>
              <button type="button" onClick={() => setForgotOpen(false)} style={{ font: "var(--text-sub)", fontFamily: "var(--font-display)", color: "var(--text-muted)", textDecoration: "underline", cursor: "pointer", textAlign: "center", background: "none", border: "none", padding: "8px 4px" }}>
                back — I remember it now
              </button>
            </form>
          </>
        ) : (
          <>
            <SectionLabel on="question" style={{ fontSize: 11 }}>
              {mode === "claim" ? "SET UP YOUR ID ✨" : "WELCOME BACK 👋"}
            </SectionLabel>
            {mode === "claim" && (
              <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 6 }}>
                Use the employee ID your manager put on the roster, then choose a 4-digit PIN.
              </div>
            )}
            <form style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }} onSubmit={handleSubmit}>
              {field("employeeCode", "Employee ID",
                <TextField id="employeeCode" name="employeeCode" autoComplete="off" spellCheck={false} autoCapitalize="characters" value={employeeCode} onChange={setEmployeeCode} required />)}
              {field("pin", mode === "claim" ? "Choose a 4-digit PIN" : "4-digit PIN",
                <TextField id="pin" type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(v) => setPin(digits(v))} required />)}
              {mode === "claim" &&
                field("confirmPin", "Confirm PIN",
                  <TextField id="confirmPin" type="password" inputMode="numeric" maxLength={4} value={confirmPin} onChange={(v) => setConfirmPin(digits(v))} required />)}
              <BoardButton type="submit" disabled={busy}>
                {mode === "claim" ? "SET UP & GO 🚀" : "GO"}
              </BoardButton>
              {mode === "signin" && (
                <button type="button" onClick={() => setForgotOpen(true)} style={{ font: "var(--text-sub)", fontFamily: "var(--font-display)", color: "var(--text-muted)", textDecoration: "underline", cursor: "pointer", textAlign: "center", background: "none", border: "none", padding: "8px 4px" }}>
                  forgot your PIN?
                </button>
              )}
            </form>
          </>
        )}
      </PaperCard>
    </>,
  );
}
