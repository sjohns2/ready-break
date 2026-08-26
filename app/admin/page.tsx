"use client";

// Manager panel, Board style (per ui_kits/break-room/manager.html): one desk
// with a sidebar — Today (icebreaker + TV controls), Board (huddle editor),
// Approvals (shout-out queue), Trivia (build + drive the game), Roster, and
// QR & screen. Auth model unchanged: username + password, bearer adminId.

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import { Badge, BoardButton, SectionLabel, TextField } from "@/components/board/core";
import { PaperCard, TileDots } from "@/components/board/pieces";
import { AppScene, Wordmark } from "@/components/board/scene";
import { SignInQRCode } from "@/components/QRCode";
import { HuddlesTab } from "./HuddleEditor";
import { Roster } from "./Roster";
import { Approvals } from "./Approvals";
import { TriviaControl } from "./TriviaControl";
import { RecentActivity } from "../components/RecentActivity";
import { errorMessage } from "@/lib/errors";
import { ICEBREAKER_BANK } from "@/lib/icebreakers";
import {
  localDateString,
  SECTION_EMOJI,
  SECTION_IDS,
  SECTION_LABELS,
  type SectionId,
} from "../../convex/lib/huddle";
import { weekdayOf } from "@/components/HuddleBoard";

type Session = { adminId: Id<"admins">; displayName: string };
type Tab = "today" | "board" | "approvals" | "trivia" | "roster" | "screen";
const TABS: Tab[] = ["today", "board", "approvals", "trivia", "roster", "screen"];

function readSession(): Session | null {
  const id = window.localStorage.getItem("adminId");
  if (!id) return null;
  const name = window.localStorage.getItem("adminDisplayName") ?? "Manager";
  return { adminId: id as Id<"admins">, displayName: name };
}

export default function AdminPage() {
  // Suspense keeps Next happy about useSearchParams (tab deep-linking).
  return (
    <Suspense
      fallback={
        <AppScene>
          <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
            <span style={{ font: "var(--text-sub)", color: "var(--text-on-scene)" }}>Loading…</span>
          </main>
        </AppScene>
      }
    >
      <AdminPageContent />
    </Suspense>
  );
}

function AdminPageContent() {
  const [session, setSession] = useState<Session | null>(null);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setSession(readSession());
    setHydrated(true);
  }, []);

  const sessionValid = useQuery(api.admin.verifySession, session ? { adminId: session.adminId } : "skip");

  if (!hydrated) {
    return (
      <AppScene>
        <main style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          <span style={{ font: "var(--text-sub)", color: "var(--text-on-scene)" }}>Loading…</span>
        </main>
      </AppScene>
    );
  }
  if (!session || sessionValid === false) return <LoginForm onLogin={setSession} />;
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
    <AppScene>
      <main style={{ maxWidth: 390, margin: "0 auto", minHeight: "100vh", padding: "0 18px", display: "flex", flexDirection: "column", justifyContent: "center" }}>
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
          <Wordmark />
        </div>
        <PaperCard>
          <SectionLabel on="question" style={{ fontSize: 11 }}>MANAGER LOGIN 🔐</SectionLabel>
          {seedStatus && !seedStatus.adminsSeeded && (
            <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 8 }}>
              No managers seeded yet — run{" "}
              <code style={{ fontSize: 11 }}>bunx convex run admin:setupAdmins &apos;{"{…}"}&apos;</code> first.
            </div>
          )}
          <form style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }} onSubmit={handleSubmit}>
            <TextField placeholder="Username" ariaLabel="Username" name="username" autoComplete="username" spellCheck={false} value={username} onChange={setUsername} required />
            <TextField placeholder="Password" ariaLabel="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword} required />
            <BoardButton type="submit" disabled={busy}>{busy ? "Logging in…" : "LOG IN"}</BoardButton>
          </form>
        </PaperCard>
      </main>
    </AppScene>
  );
}

function NavItem({ children, active, count, onClick }: {
  children: React.ReactNode;
  active?: boolean;
  count?: number;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      style={{
        display: "flex", alignItems: "center", gap: 8,
        font: "var(--text-title)", fontFamily: "var(--font-display)",
        color: active ? "var(--ink-on-paper)" : "var(--text-muted)",
        background: active ? "var(--paper-2)" : "transparent",
        border: active ? "var(--border-chip)" : "2px solid transparent",
        borderRadius: "var(--radius-row)", padding: "7px 10px",
        cursor: "pointer", textAlign: "left",
      }}
    >
      <span style={{ flex: 1 }}>{children}</span>
      {count != null && count > 0 && <Badge variant="new">{count}</Badge>}
    </button>
  );
}

function Panel({ session, onLogout }: { session: Session; onLogout: () => void }) {
  // The active tab lives in the URL (?tab=approvals) so it survives refresh,
  // works with the back button, and can be deep-linked or bookmarked.
  const router = useRouter();
  const params = useSearchParams();
  const fromUrl = params.get("tab") as Tab | null;
  const tab: Tab = fromUrl && TABS.includes(fromUrl) ? fromUrl : "today";
  const setTab = (t: Tab) =>
    router.replace(t === "today" ? "/admin" : `/admin?tab=${t}`, { scroll: false });
  const pending = useQuery(api.shoutouts.listPending, { adminId: session.adminId }) ?? [];

  return (
    <AppScene>
      <main style={{ maxWidth: 980, margin: "0 auto", padding: 18, display: "flex", flexDirection: "column", gap: 12, minHeight: "100vh", boxSizing: "border-box" }}>
        <h1 className="sr-only">Ready? Break! manager panel</h1>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <Wordmark />
          <Badge variant="pill">MANAGER · {session.displayName.toUpperCase()}</Badge>
          <span style={{ marginLeft: "auto", display: "flex", gap: 8 }}>
            <Link href="/display" target="_blank" style={{ textDecoration: "none" }}>
              <Badge variant="pill">📺 OPEN TV</Badge>
            </Link>
            <button type="button" onClick={onLogout} style={{ cursor: "pointer", background: "none", border: "none", padding: 0 }}>
              <Badge variant="pill">LOG OUT</Badge>
            </button>
          </span>
        </div>

        {/* Sidebar desk on wide screens; wraps to a chip row on phones so the
            TV remote works one-handed in the break room (see globals.css). */}
        <div className="admin-shell">
          <nav className="admin-nav" aria-label="Manager panel sections">
            <NavItem active={tab === "today"} onClick={() => setTab("today")}>▶ Today</NavItem>
            <NavItem active={tab === "board"} onClick={() => setTab("board")}>📌 Board</NavItem>
            <NavItem active={tab === "approvals"} count={pending.length} onClick={() => setTab("approvals")}>🎖️ Approvals</NavItem>
            <NavItem active={tab === "trivia"} onClick={() => setTab("trivia")}>🧠 Trivia</NavItem>
            <NavItem active={tab === "roster"} onClick={() => setTab("roster")}>👥 Roster</NavItem>
            <NavItem active={tab === "screen"} onClick={() => setTab("screen")}>⚙️ QR &amp; screen</NavItem>
          </nav>

          {/* Main */}
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
            {tab === "today" && <TodayTab adminId={session.adminId} />}
            {tab === "board" && <HuddlesTab adminId={session.adminId} />}
            {tab === "approvals" && <Approvals adminId={session.adminId} />}
            {tab === "trivia" && <TriviaControl adminId={session.adminId} />}
            {tab === "roster" && <Roster adminId={session.adminId} />}
            {tab === "screen" && <ScreenTab />}
          </div>
        </div>
      </main>
    </AppScene>
  );
}

/* ── Today: icebreaker + publish + TV remote ───────────────────────────── */

function TodayTab({ adminId }: { adminId: Id<"admins"> }) {
  const today = localDateString(new Date());
  const huddles = useQuery(api.huddles.listAll, { adminId }) ?? [];
  const huddle = huddles.find((h) => h.date === today);
  const answers = useQuery(api.huddles.listIcebreakerAnswers, huddle ? { huddleId: huddle._id } : "skip") ?? [];
  const teamSize = useQuery(api.access.teamSize) ?? 0;

  const create = useMutation(api.huddles.create);
  const update = useMutation(api.huddles.update);
  const setStatus = useMutation(api.huddles.setStatus);
  const setLiveSection = useMutation(api.huddles.setLiveSection);

  const [customQ, setCustomQ] = useState("");
  const [bankIndex, setBankIndex] = useState(0);

  async function surpriseMe() {
    if (!huddle) return;
    const q = ICEBREAKER_BANK[bankIndex % ICEBREAKER_BANK.length];
    setBankIndex((i) => i + 1);
    try {
      await update({ adminId, huddleId: huddle._id, patch: { icebreakerQuestion: q } });
    } catch (err: unknown) {
      toast.error(errorMessage(err, "Couldn't swap the question."));
    }
  }

  if (!huddle) {
    return (
      <PaperCard>
        <SectionLabel on="question">TODAY — {weekdayOf(today)}</SectionLabel>
        <div style={{ font: "var(--text-title)", marginTop: 8 }}>No huddle for today yet.</div>
        <BoardButton
          style={{ marginTop: 10 }}
          onClick={() =>
            void create({ adminId, date: today, icebreakerQuestion: ICEBREAKER_BANK[0] })
              .then(() => toast.success("Created — it's a draft until you publish."))
              .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't create it.")))
          }
        >
          + CREATE TODAY&apos;S HUDDLE
        </BoardButton>
      </PaperCard>
    );
  }

  const published = huddle.status === "published";

  return (
    <>
      {/* Icebreaker */}
      <PaperCard style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <Badge variant="live">ICEBREAKER</Badge>
        <span style={{ font: "var(--text-title)", flex: 1, minWidth: 180 }}>
          {huddle.icebreakerQuestion ? `“${huddle.icebreakerQuestion}”` : "No question set."}
        </span>
        <BoardButton variant="paper" size="sm" onClick={() => void surpriseMe()}>🎲 SURPRISE ME</BoardButton>
      </PaperCard>
      <PaperCard size="row">
        <form
          style={{ display: "flex", gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            if (!customQ.trim()) return;
            void update({ adminId, huddleId: huddle._id, patch: { icebreakerQuestion: customQ.trim() } })
              .then(() => { setCustomQ(""); toast.success("Question set."); })
              .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't save it.")));
          }}
        >
          <TextField placeholder="…or write your own question" value={customQ} onChange={setCustomQ} />
          <BoardButton type="submit" size="sm">SET</BoardButton>
        </form>
      </PaperCard>

      {/* Status + answers */}
      <PaperCard>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <SectionLabel on="question">THE BOARD — {weekdayOf(today)}</SectionLabel>
          <Badge variant={published ? "live" : "chip"}>{published ? "LIVE" : "DRAFT"}</Badge>
          <span style={{ marginLeft: "auto" }}>
            <BoardButton
              variant={published ? "paper" : "primary"}
              size="sm"
              onClick={() =>
                void setStatus({ adminId, huddleId: huddle._id, status: published ? "draft" : "published" })
                  .then(() => toast.success(published ? "Unpublished." : "The Board is live! 🎉"))
                  .catch((err: unknown) => toast.error(errorMessage(err, "Couldn't update.")))
              }
            >
              {published ? "UNPUBLISH" : "▶ PUBLISH"}
            </BoardButton>
          </span>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10 }}>
          <span style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>icebreaker answers</span>
          <TileDots total={Math.max(teamSize, answers.length, 1)} filled={answers.length} />
        </div>
      </PaperCard>

      {/* TV remote */}
      {published && (
        <PaperCard>
          <SectionLabel on="question">TV REMOTE — WHAT&apos;S ON SCREEN</SectionLabel>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 7, marginTop: 10 }}>
            <BoardButton
              variant={!huddle.liveSection ? "ink" : "paper"}
              size="sm"
              onClick={() => void setLiveSection({ adminId, huddleId: huddle._id, section: null })}
            >
              AGENDA
            </BoardButton>
            {SECTION_IDS.map((s: SectionId) => (
              <BoardButton
                key={s}
                variant={huddle.liveSection === s ? "ink" : "paper"}
                size="sm"
                onClick={() => void setLiveSection({ adminId, huddleId: huddle._id, section: s })}
              >
                {SECTION_EMOJI[s]} {SECTION_LABELS[s]}
              </BoardButton>
            ))}
          </div>
          <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 8 }}>
            Heads up: a live trivia game takes over the big screen automatically.
          </div>
        </PaperCard>
      )}
    </>
  );
}

/* ── QR & screen ───────────────────────────────────────────────────────── */

function ScreenTab() {
  return (
    <>
      <PaperCard style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <SignInQRCode size={150} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <SectionLabel on="question">SCAN TO JOIN</SectionLabel>
          <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 6 }}>
            Employees scan to open the Board — print it, tape it by the time clock, put it on the TV.
          </div>
          <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
            <Link href="/qr" target="_blank" style={{ textDecoration: "none" }}>
              <BoardButton variant="paper" size="sm">🖨 PRINTABLE PAGE</BoardButton>
            </Link>
            <Link href="/display" target="_blank" style={{ textDecoration: "none" }}>
              <BoardButton variant="paper" size="sm">📺 OPEN TV DISPLAY</BoardButton>
            </Link>
          </div>
        </div>
      </PaperCard>
      <PaperCard>
        <SectionLabel on="question">PAPER TRAIL</SectionLabel>
        <div style={{ marginTop: 8 }}>
          <RecentActivity />
        </div>
      </PaperCard>
    </>
  );
}
