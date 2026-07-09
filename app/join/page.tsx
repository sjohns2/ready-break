"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "../../convex/_generated/api";
import { errorMessage } from "@/lib/errors";
import type { Id } from "../../convex/_generated/dataModel";
import { JOIN_CLOSES_AT } from "../../convex/lib/schedule";

// Phase 02 join/recover surface per ADR 0008, reshaped by the 2026-07
// PIN-reset spec:
//   * "create" and "recover" are now two equal tabs; NAME_TAKEN on create
//     still auto-flips into recover.
//   * Recover tab has a "Forgot PIN?" request path (admin-mediated reset).
//   * A recover that comes back `mustChangePin` (temp PIN) does NOT persist
//     the session; the user must set a new PIN first. localStorage is only
//     written after changePin succeeds, so a temp-PIN session can never
//     reach the app.
type Mode = "create" | "recover";

function JoinPageContent() {
  const router = useRouter();
  const params = useSearchParams();
  const codeFromUrl = params.get("code") ?? "";

  const settings = useQuery(api.access.getSettings);
  const join = useMutation(api.access.join);
  const recover = useMutation(api.access.recover);
  const requestPinReset = useMutation(api.access.requestPinReset);
  const changePin = useMutation(api.access.changePin);

  const [mode, setMode] = useState<Mode>("create");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [code, setCode] = useState(codeFromUrl);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [pin, setPin] = useState("");
  // Set when recover accepted a temp PIN: the id is held in memory (NOT in
  // localStorage) until the new PIN is saved.
  const [pendingChange, setPendingChange] = useState<Id<"contestants"> | null>(null);
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");

  useEffect(() => {
    if (codeFromUrl) setCode(codeFromUrl);
  }, [codeFromUrl]);

  function pickId(result: unknown): string {
    if (
      typeof result === "object" &&
      result !== null &&
      "contestantId" in result &&
      typeof (result as { contestantId: unknown }).contestantId === "string"
    ) {
      return (result as { contestantId: string }).contestantId;
    }
    // Backstop for older Phase 01 callers; remove once the app is fully on
    // the { contestantId } contract.
    return result as unknown as string;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim() || pin.length !== 4) {
      toast.error("First + last name and a 4-digit PIN are required.");
      return;
    }
    try {
      if (mode === "create") {
        if (!code.trim()) {
          toast.error("Enter the access code (or scan the QR).");
          return;
        }
        const result = await join({ code, firstName, lastName, pin });
        localStorage.setItem("contestantId", pickId(result));
        toast.success("Welcome — your bracket is ready.");
        router.push("/bracket");
      } else {
        const result = await recover({ firstName, lastName, pin });
        if (result.mustChangePin) {
          // Temp PIN accepted. Hold the id in memory only — the session
          // persists after the forced PIN change, never before.
          setPendingChange(result.contestantId);
          toast.message("Temp PIN accepted — choose your new PIN.");
          return;
        }
        localStorage.setItem("contestantId", result.contestantId);
        toast.success("Welcome back.");
        router.push("/bracket");
      }
    } catch (e: unknown) {
      const msg = errorMessage(e, "Something went wrong.");
      if (msg === "NAME_TAKEN") {
        setMode("recover");
        toast.message(
          "That name is already in our pool. Enter your PIN to re-link.",
        );
      } else {
        toast.error(msg);
      }
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    if (!firstName.trim() || !lastName.trim()) {
      toast.error("Enter your first and last name.");
      return;
    }
    try {
      await requestPinReset({ firstName, lastName });
      toast.success("Request sent — ask the admin for your temp PIN.");
      setForgotOpen(false);
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Something went wrong."));
    }
  }

  async function handleChangePin(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingChange) return;
    if (newPin.length !== 4) {
      toast.error("Your new PIN must be 4 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      toast.error("PINs don't match.");
      return;
    }
    try {
      await changePin({
        contestantId: pendingChange,
        currentPin: pin,
        newPin,
      });
      localStorage.setItem("contestantId", pendingChange);
      toast.success("PIN updated — welcome back!");
      router.push("/bracket");
    } catch (e: unknown) {
      toast.error(errorMessage(e, "Something went wrong."));
    }
  }

  const codeValid = !!settings?.accessCodeValid;
  const joinClosed = !!settings?.r16Locked || Date.now() >= JOIN_CLOSES_AT;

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
        inputMode="numeric"
        pattern="\d{4}"
        maxLength={4}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
        required
      />
    </div>
  );

  // Forced PIN change step — replaces the whole card until the new PIN is
  // saved. A refresh drops pendingChange and lands back on the join page's
  // create tab (mode defaults to "create"); the temp PIN still works and
  // re-enters this step via the recover tab.
  if (pendingChange) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-6">
        <div className="mb-5 text-center">
          <div className="font-display text-3xl font-bold text-primary">⚽ Ready? Break!</div>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">
            World Cup Bracket Challenge
          </p>
        </div>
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
              {pinInput("confirmPin", confirmPin, setConfirmPin, "Confirm new PIN")}
              <Button
                type="submit"
                size="lg"
                className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25"
              >
                Save PIN &amp; sign in ✅
              </Button>
            </form>
          </CardContent>
        </Card>
      </main>
    );
  }

  const nameFields = (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <Label htmlFor="first">First name</Label>
        <Input
          id="first"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          required
        />
      </div>
      <div>
        <Label htmlFor="last">Last name</Label>
        <Input
          id="last"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          required
        />
      </div>
    </div>
  );

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-6">
      <div className="mb-5 text-center">
        <div className="font-display text-3xl font-bold text-primary">⚽ Ready? Break!</div>
        <p className="mt-1 text-sm font-semibold text-muted-foreground">
          World Cup Bracket Challenge
        </p>
      </div>
      <Tabs
        value={mode}
        onValueChange={(v) => {
          setMode(v as Mode);
          setForgotOpen(false);
        }}
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="create">New bracket 🎉</TabsTrigger>
          <TabsTrigger value="recover">I have a bracket 👋</TabsTrigger>
        </TabsList>
      </Tabs>
      <Card className="mt-3 rounded-3xl">
        <CardHeader>
          <CardTitle className="text-xl">
            {mode === "create"
              ? "Create your bracket 🎉"
              : forgotOpen
                ? "Request a PIN reset 🆘"
                : "Welcome back 👋"}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!codeValid && mode === "create" && (
            <p className="mb-3 text-sm text-rose-400">
              The contest isn&apos;t open yet — ask an admin to seed the access
              code.
            </p>
          )}
          {codeValid && joinClosed && mode === "create" && (
            <p className="mb-3 text-sm text-rose-400">
              Joining is closed — the Final has kicked off.
            </p>
          )}
          {mode === "recover" && forgotOpen ? (
            <form className="space-y-3" onSubmit={handleForgot}>
              <p className="text-sm text-muted-foreground">
                Enter your name and we&apos;ll flag your bracket for the admin.
                They&apos;ll hand you a temp PIN to sign back in.
              </p>
              {nameFields}
              <Button
                type="submit"
                size="lg"
                className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25"
              >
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
              {mode === "create" && (
                <div>
                  <Label htmlFor="code">Access code</Label>
                  <Input
                    id="code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                  />
                </div>
              )}
              {nameFields}
              {pinInput("pin", pin, setPin, "4-digit PIN")}
              <Button
                type="submit"
                size="lg"
                className="w-full rounded-2xl font-display font-semibold shadow-md shadow-primary/25"
              >
                {mode === "create" ? "Create my bracket 🚀" : "Re-link 🔗"}
              </Button>
              {mode === "recover" && (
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

export default function JoinPage() {
  // Suspense keeps Next 15 happy when useSearchParams renders on the server.
  return (
    <Suspense
      fallback={
        <main className="mx-auto max-w-md px-4 py-6 text-sm text-muted-foreground">
          Loading…
        </main>
      }
    >
      <JoinPageContent />
    </Suspense>
  );
}
