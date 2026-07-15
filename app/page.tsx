"use client";

// Employee sign-in. Two tabs: returning sign-in (default — most scans are
// repeat visitors) and first-time claim (choose your PIN). The verbatim
// ALREADY_CLAIMED / NOT_CLAIMED error tokens flip between tabs so nobody
// dead-ends on the wrong one. A manager-issued temp PIN (mustChangePin)
// forces a new PIN before the session persists — same contract the bracket
// era used for recover.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "../convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import type { Id } from "../convex/_generated/dataModel";

type Mode = "signin" | "claim";

function Brand() {
  return (
    <div className="mb-5 text-center">
      <div className="font-display text-3xl font-bold text-primary">🏈 Ready? Break!</div>
      <p className="mt-1 text-sm font-semibold text-muted-foreground">
        Your daily team huddle, on your phone
      </p>
    </div>
  );
}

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
  const existing = useQuery(
    api.access.getEmployee,
    storedId ? { employeeId: storedId } : "skip",
  );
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

  const pinInput = (
    id: string,
    value: string,
    onChange: (v: string) => void,
    label: string,
  ) => (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        value={value}
        type="password"
        inputMode="numeric"
        pattern="\d{4}"
        maxLength={4}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        required
      />
    </div>
  );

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
        toast.success(`Welcome, ${r.firstName}! 🎉`);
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
      toast.success("Request sent — a manager will give you a temp PIN.");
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

  if (!hydrated || (storedId && existing === undefined)) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center justify-center px-4">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </main>
    );
  }

  if (pendingChange) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-6">
        <Brand />
        <Card className="rounded-3xl">
          <CardHeader>
            <CardTitle className="text-xl">Set your new PIN 🔐</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="mb-3 text-sm text-muted-foreground">
              Your temp PIN worked. Pick a new 4-digit PIN to finish signing in.
            </p>
            <form className="space-y-3" onSubmit={handleChangePin}>
              {pinInput("newPin", newPin, setNewPin, "New 4-digit PIN")}
              {pinInput("newPin2", newPin2, setNewPin2, "Confirm new PIN")}
              <Button type="submit" size="lg" className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25">
                Save PIN &amp; sign in ✅
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-6">
      <Brand />
      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v as Mode);
          setForgotOpen(false);
        }}
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="signin">Sign in 👋</TabsTrigger>
          <TabsTrigger value="claim">First time here ✨</TabsTrigger>
        </TabsList>
      </Tabs>
      <Card className="mt-3 rounded-3xl">
        <CardHeader>
          <CardTitle className="text-xl">
            {mode === "claim"
              ? "Set up your ID ✨"
              : forgotOpen
                ? "Request a PIN reset 🆘"
                : "Welcome back 👋"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {mode === "signin" && forgotOpen ? (
            <form className="space-y-3" onSubmit={handleForgot}>
              <p className="text-sm text-muted-foreground">
                Enter your employee ID and we&apos;ll flag it for a manager.
                They&apos;ll hand you a temp PIN to sign back in.
              </p>
              <div>
                <Label htmlFor="code">Employee ID</Label>
                <Input
                  id="code"
                  value={employeeCode}
                  autoCapitalize="characters"
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" size="lg" className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25">
                Request PIN reset 📨
              </Button>
              <button
                type="button"
                className="block w-full text-center text-xs font-semibold text-muted-foreground underline"
                onClick={() => setForgotOpen(false)}
              >
                Back — I remember my PIN.
              </button>
            </form>
          ) : (
            <form className="space-y-3" onSubmit={handleSubmit}>
              {mode === "claim" && (
                <p className="text-sm text-muted-foreground">
                  Use the employee ID your manager added to the roster, then
                  choose a 4-digit PIN you&apos;ll sign in with.
                </p>
              )}
              <div>
                <Label htmlFor="employeeCode">Employee ID</Label>
                <Input
                  id="employeeCode"
                  value={employeeCode}
                  autoCapitalize="characters"
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  required
                />
              </div>
              {pinInput("pin", pin, setPin, mode === "claim" ? "Choose a 4-digit PIN" : "4-digit PIN")}
              {mode === "claim" && pinInput("confirmPin", confirmPin, setConfirmPin, "Confirm PIN")}
              <Button
                type="submit"
                size="lg"
                disabled={busy}
                className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25"
              >
                {mode === "claim" ? "Set up & sign in 🚀" : "Sign in"}
              </Button>
              {mode === "signin" && (
                <button
                  type="button"
                  className="block w-full text-center text-xs font-semibold text-muted-foreground underline"
                  onClick={() => setForgotOpen(true)}
                >
                  Forgot your PIN?
                </button>
              )}
            </form>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
