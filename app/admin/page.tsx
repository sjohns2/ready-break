"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, type ReactMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecentActivity } from "../components/RecentActivity";
import { AdminBracket } from "./AdminBracket";
import { PinResets } from "./PinResets";
import { KICKOFFS, formatKickoffET } from "../../convex/lib/schedule";
import { errorMessage } from "@/lib/errors";

type Session = { adminId: Id<"admins">; displayName: string };
type Settings = FunctionReturnType<typeof api.access.getSettings>;
type SetLockFn = ReactMutation<typeof api.admin.setLock>;

function readSession(): Session | null {
  const id = window.localStorage.getItem("adminId");
  if (!id) return null;
  const name = window.localStorage.getItem("adminDisplayName") ?? "Admin";
  return { adminId: id as Id<"admins">, displayName: name };
}

export default function AdminPage() {
  // localStorage is only read after mount: reading it during the first render
  // makes the server (login form) and client (panel) disagree and trips
  // React's hydration check.
  const [session, setSession] = useState<Session | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setSession(readSession());
    setHydrated(true);
  }, []);

  // verifySession always runs; if the stored id is stale, the query returns
  // false and the login form is shown below.
  const sessionValid = useQuery(
    api.admin.verifySession,
    session ? { adminId: session.adminId } : "skip",
  );

  if (!hydrated) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
        <p className="text-sm text-muted-foreground">Loading…</p>
      </main>
    );
  }
  if (!session || sessionValid === false) {
    return <LoginForm onLogin={setSession} />;
  }
  return <Panel session={session} onLogout={() => {
    window.localStorage.removeItem("adminId");
    window.localStorage.removeItem("adminDisplayName");
    setSession(null);
  }} />;
}

function LoginForm({ onLogin }: { onLogin: (s: Session) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const login = useMutation(api.admin.login);
  const seedStatus = useQuery(api.admin.isSeeded, {});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await login({ username, password });
      window.localStorage.setItem("adminId", r.adminId);
      window.localStorage.setItem("adminDisplayName", r.displayName);
      onLogin({ adminId: r.adminId as Id<"admins">, displayName: r.displayName });
      toast.success(`Logged in as ${r.displayName}.`);
    } catch (e) {
      toast.error(errorMessage(e, "Login failed."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-md px-4 py-10 space-y-4">
      <h1 className="text-2xl font-semibold tracking-tight">Admin login 🔐</h1>
      {seedStatus && !seedStatus.adminsSeeded && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-base">No admins seeded yet</CardTitle>
            <CardDescription>
              Run <code className="text-xs">bunx convex run access:setupAdmins &apos;{"{"}...{"}"}&apos;</code>{" "}
              from the terminal to seed the two named admins.
            </CardDescription>
          </CardHeader>
        </Card>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <Label htmlFor="username">Username</Label>
          <Input id="username" value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" required />
        </div>
        <div>
          <Label htmlFor="password">Password</Label>
          <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </div>
        <Button type="submit" disabled={busy} className="w-full rounded-2xl font-display font-semibold">
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </form>
    </main>
  );
}

function Panel({ session, onLogout }: { session: Session; onLogout: () => void }) {
  const settings = useQuery(api.access.getSettings);
  const results = useQuery(api.admin.allResults) ?? [];
  const setLock = useMutation(api.admin.setLock);
  const rotateAccessCode = useMutation(api.admin.rotateAccessCode);
  const resetAdminPassword = useMutation(api.admin.resetAdminPassword);
  const pendingResets = useQuery(api.admin.pendingPinResets, { adminId: session.adminId }) ?? [];
  const contestants = useQuery(api.admin.listContestants, { adminId: session.adminId }) ?? [];

  const [rotateTo, setRotateTo] = useState("");
  const [resetPw, setResetPw] = useState({ targetAdminId: "", password: "", newPassword: "" });

  async function doRotate(e: React.FormEvent) {
    e.preventDefault();
    await rotateAccessCode({ adminId: session.adminId, newCode: rotateTo });
    toast.success("Access code rotated.");
    setRotateTo("");
  }

  async function doResetPw(e: React.FormEvent) {
    e.preventDefault();
    await resetAdminPassword({
      adminId: session.adminId,
      password: resetPw.password,
      targetAdminId: resetPw.targetAdminId as Id<"admins">,
      newPassword: resetPw.newPassword,
    });
    toast.success("Admin password reset.");
    setResetPw({ targetAdminId: "", password: "", newPassword: "" });
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <header className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin · {session.displayName}</h1>
          <div className="flex gap-3">
            <a href="/dashboard" className="text-[11px] font-semibold text-muted-foreground underline">
              View public site →
            </a>
            <a href="/qr" className="text-[11px] font-semibold text-primary underline">
              Share join QR →
            </a>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={onLogout}>Sign out</Button>
      </header>

      <Tabs defaultValue="matches">
        <TabsList className="w-full sm:w-auto">
          <TabsTrigger value="matches">⚽ Matches</TabsTrigger>
          <TabsTrigger value="tools">
            🔧 Tools
            {pendingResets.length > 0 && (
              <Badge className="ml-1 h-5 min-w-5 justify-center px-1">{pendingResets.length}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="matches" className="space-y-6 pt-2">
          <LockControls settings={settings} setLock={setLock} adminId={session.adminId} />
          <AdminBracket adminId={session.adminId} results={results} />
        </TabsContent>

        <TabsContent value="tools" className="pt-2">
          <div className="grid gap-6 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Rotate access code</CardTitle>
                <CardDescription>For when the QR passcode leaks. No password re-prompt.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={doRotate} className="flex items-end gap-2">
                  <div className="flex-1">
                    <Label htmlFor="rotate">New code</Label>
                    <Input id="rotate" value={rotateTo} onChange={(e) => setRotateTo(e.target.value)} required />
                  </div>
                  <Button type="submit">Rotate</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">PIN resets</CardTitle>
                <CardDescription>
                  Temp PINs are shown once and force a change at next sign-in. Re-prompts your password.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <PinResets
                  adminId={session.adminId}
                  pending={pendingResets}
                  contestants={contestants}
                />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Reset an admin password</CardTitle>
                <CardDescription>Destructive — re-prompts your password.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={doResetPw} className="space-y-2">
                  <Input placeholder="Target admin id" value={resetPw.targetAdminId} onChange={(e) => setResetPw({ ...resetPw, targetAdminId: e.target.value })} required />
                  <Input type="password" placeholder="Your CURRENT password" value={resetPw.password} onChange={(e) => setResetPw({ ...resetPw, password: e.target.value })} required />
                  <Input type="password" placeholder="New password" value={resetPw.newPassword} onChange={(e) => setResetPw({ ...resetPw, newPassword: e.target.value })} required />
                  <Button type="submit" className="w-full">Reset password</Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent admin activity</CardTitle>
                <CardDescription>Latest entries, newest first.</CardDescription>
              </CardHeader>
              <CardContent className="text-xs">
                <RecentActivity limit={25} />
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </main>
  );
}

function LockControls({
  settings, setLock, adminId,
}: {
  settings: Settings | undefined;
  setLock: SetLockFn;
  adminId: Id<"admins">;
}) {
  const r32Locked = !!settings?.r32Locked;
  const r16Locked = !!settings?.r16Locked;

  async function setManual(round: "R32" | "R16", value: boolean) {
    await setLock({ adminId, round, mode: "manual", value });
  }

  return (
    <Card className="border-amber-500/40 bg-amber-500/5">
      <CardHeader>
        <CardTitle className="text-base">Lock controls</CardTitle>
        <CardDescription>
          Each match locks automatically at its real kickoff. These switches are an
          emergency force-lock only (R16+ also closes joining).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <LockRow label="R32 (tutorial)" isLocked={r32Locked} onManual={(v) => setManual("R32", v)} />
        <LockRow label="R16+ (everything)" isLocked={r16Locked} onManual={(v) => setManual("R16", v)} />
        <div className="sm:col-span-2 border-t pt-3">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">Kickoff / lock schedule (ET)</p>
          <div className="grid grid-cols-2 gap-x-6 gap-y-0.5 text-xs sm:grid-cols-4">
            {Object.entries(KICKOFFS)
              .sort(([, a], [, b]) => a - b)
              .map(([slotId, at]) => (
                <div key={slotId} className="flex justify-between gap-2">
                  <span className="font-medium">{slotId}</span>
                  <span className={Date.now() >= at ? "text-muted-foreground line-through" : ""}>
                    {formatKickoffET(at)}
                  </span>
                </div>
              ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function LockRow({
  label, isLocked, onManual,
}: {
  label: string;
  isLocked: boolean;
  onManual: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-2">
        <span className="font-medium">{label}</span>
        {isLocked ? <Badge variant="destructive">Force-locked</Badge> : <Badge>Auto (per match)</Badge>}
      </div>
      <div className="flex items-center gap-2">
        <Label htmlFor={`manual-${label}`} className="text-xs">Force lock</Label>
        <Switch id={`manual-${label}`} checked={isLocked} onCheckedChange={(v) => onManual(v)} />
      </div>
    </div>
  );
}
