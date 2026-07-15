"use client";

// Manager dashboard: huddles (create days in advance, edit, publish, drive
// the TV), roster + PIN resets, and the activity feed. Auth model unchanged
// from the bracket era: username + password, bearer adminId in localStorage.

import { useEffect, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RecentActivity } from "../components/RecentActivity";
import { HuddleEditor } from "./HuddleEditor";
import { Roster } from "./Roster";
import { errorMessage } from "@/lib/errors";
import {
  localDateString,
  SECTION_EMOJI,
  SECTION_IDS,
  SECTION_LABELS,
  type SectionId,
} from "../../convex/lib/huddle";

type Session = { adminId: Id<"admins">; displayName: string };

function readSession(): Session | null {
  const id = window.localStorage.getItem("adminId");
  if (!id) return null;
  const name = window.localStorage.getItem("adminDisplayName") ?? "Manager";
  return { adminId: id as Id<"admins">, displayName: name };
}

export default function AdminPage() {
  // localStorage only after mount — hydration safety.
  const [session, setSession] = useState<Session | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setSession(readSession());
    setHydrated(true);
  }, []);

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
  return (
    <Panel
      session={session}
      onLogout={() => {
        window.localStorage.removeItem("adminId");
        window.localStorage.removeItem("adminDisplayName");
        setSession(null);
      }}
    />
  );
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
    <main className="mx-auto max-w-md space-y-4 px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Manager login 🔐</h1>
      {seedStatus && !seedStatus.adminsSeeded && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-base">No managers seeded yet</CardTitle>
            <CardDescription>
              Run <code className="text-xs">bunx convex run admin:setupAdmins &apos;{"{"}...{"}"}&apos;</code>{" "}
              from the terminal to seed manager accounts.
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
  const huddles = useQuery(api.huddles.listAll, { adminId: session.adminId }) ?? [];
  const roster = useQuery(api.admin.listEmployees, { adminId: session.adminId }) ?? [];
  const create = useMutation(api.huddles.create);
  const setStatus = useMutation(api.huddles.setStatus);
  const removeHuddle = useMutation(api.huddles.remove);
  const setLiveSection = useMutation(api.huddles.setLiveSection);

  const today = localDateString(new Date());
  const [newDate, setNewDate] = useState(today);
  const [newQuestion, setNewQuestion] = useState("");
  const [editingId, setEditingId] = useState<Id<"huddles"> | null>(null);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await create({
        adminId: session.adminId,
        date: newDate,
        icebreakerQuestion: newQuestion.trim() || undefined,
      });
      setNewQuestion("");
      setEditingId(r.huddleId);
      toast.success(`Huddle created for ${newDate} — it's a draft until you publish.`);
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't create the huddle."));
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-6 pb-24">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <div className="font-display text-2xl font-bold text-primary">🏈 Ready? Break!</div>
          <p className="text-sm font-semibold text-muted-foreground">
            Manager dashboard — {session.displayName}
          </p>
        </div>
        <div className="flex gap-1">
          <Button asChild variant="outline" size="sm" className="rounded-2xl text-xs">
            <Link href="/display" target="_blank">Open TV display ↗</Link>
          </Button>
          <Button variant="ghost" size="sm" className="rounded-2xl text-xs" onClick={onLogout}>
            Log out
          </Button>
        </div>
      </header>

      <Tabs defaultValue="huddles">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="huddles">Huddles</TabsTrigger>
          <TabsTrigger value="roster">Roster</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
        </TabsList>

        <TabsContent value="huddles" className="mt-3 space-y-4">
          <Card className="rounded-3xl">
            <CardHeader>
              <CardTitle className="text-base">New huddle</CardTitle>
              <CardDescription>Set up as many days ahead as you like — drafts stay hidden until published.</CardDescription>
            </CardHeader>
            <CardContent>
              <form className="flex flex-wrap items-end gap-2" onSubmit={handleCreate}>
                <div>
                  <Label htmlFor="date">Date</Label>
                  <Input id="date" type="date" value={newDate} onChange={(e) => setNewDate(e.target.value)} required />
                </div>
                <div className="min-w-48 flex-1">
                  <Label htmlFor="q">Icebreaker (optional)</Label>
                  <Input id="q" value={newQuestion} onChange={(e) => setNewQuestion(e.target.value)} placeholder="What 3 things would you take to a deserted island?" />
                </div>
                <Button type="submit" className="rounded-2xl font-display font-semibold">Create</Button>
              </form>
            </CardContent>
          </Card>

          {huddles.map((h) => (
            <Card key={h._id} className="rounded-3xl">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <CardTitle className="text-base">
                    {h.date}
                    {h.date === today && <span className="ml-2 text-xs font-semibold text-primary-soft">today</span>}
                    <Badge variant={h.status === "published" ? "default" : "outline"} className="ml-2 rounded-full text-[10px]">
                      {h.status}
                    </Badge>
                  </CardTitle>
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="outline" className="rounded-2xl text-xs" onClick={() => setEditingId(editingId === h._id ? null : h._id)}>
                      {editingId === h._id ? "Close editor" : "Edit"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-2xl text-xs"
                      onClick={async () => {
                        try {
                          await setStatus({
                            adminId: session.adminId,
                            huddleId: h._id,
                            status: h.status === "published" ? "draft" : "published",
                          });
                          toast.success(h.status === "published" ? "Unpublished." : "Published! 🎉");
                        } catch (err: unknown) {
                          toast.error(errorMessage(err, "Couldn't update."));
                        }
                      }}
                    >
                      {h.status === "published" ? "Unpublish" : "Publish"}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-2xl text-xs text-destructive"
                      onClick={async () => {
                        if (!window.confirm(`Delete the ${h.date} huddle? This can't be undone.`)) return;
                        try {
                          await removeHuddle({ adminId: session.adminId, huddleId: h._id });
                          if (editingId === h._id) setEditingId(null);
                          toast.success("Deleted.");
                        } catch (err: unknown) {
                          toast.error(errorMessage(err, "Couldn't delete."));
                        }
                      }}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                {h.status === "published" && h.date === today && (
                  <div className="mt-2">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      TV display — what&apos;s on screen
                    </p>
                    <div className="flex flex-wrap gap-1">
                      <Button
                        size="sm"
                        variant={!h.liveSection ? "default" : "outline"}
                        className="rounded-2xl text-xs"
                        onClick={() => setLiveSection({ adminId: session.adminId, huddleId: h._id, section: null })}
                      >
                        Agenda
                      </Button>
                      {SECTION_IDS.map((s: SectionId) => (
                        <Button
                          key={s}
                          size="sm"
                          variant={h.liveSection === s ? "default" : "outline"}
                          className="rounded-2xl text-xs"
                          onClick={() => setLiveSection({ adminId: session.adminId, huddleId: h._id, section: s })}
                        >
                          {SECTION_EMOJI[s]} {SECTION_LABELS[s]}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </CardHeader>
              {editingId === h._id && (
                <CardContent>
                  <HuddleEditor adminId={session.adminId} huddle={h} roster={roster} />
                </CardContent>
              )}
            </Card>
          ))}
          {huddles.length === 0 && (
            <p className="text-sm text-muted-foreground">No huddles yet — create your first one above.</p>
          )}
        </TabsContent>

        <TabsContent value="roster" className="mt-3">
          <Roster adminId={session.adminId} />
        </TabsContent>

        <TabsContent value="activity" className="mt-3">
          <Card className="rounded-3xl">
            <CardHeader>
              <CardTitle className="text-base">Recent manager activity</CardTitle>
            </CardHeader>
            <CardContent>
              <RecentActivity />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </main>
  );
}
