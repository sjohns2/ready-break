"use client";

// Route-level error boundary for /admin. The panel's queries throw when
// `localStorage.adminId` goes stale (manager row deleted, or a leftover id
// from another deployment fails `v.id("admins")` validation) — without this
// boundary that bricks the page with no way back. Recovery: drop the stored
// session and re-render the segment, which lands on the login form.

import { useEffect } from "react";
import { BoardButton } from "@/components/board/core";
import { PaperCard } from "@/components/board/pieces";

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    window.localStorage.removeItem("adminId");
    window.localStorage.removeItem("adminDisplayName");
  }, [error]);

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 20, background: "var(--scene-bg)" }}>
      <PaperCard style={{ maxWidth: 340, textAlign: "center" }}>
        <div style={{ font: "var(--text-title)" }}>Manager session reset</div>
        <div style={{ font: "var(--text-sub)", color: "var(--text-muted)", marginTop: 6 }}>
          Something went wrong loading the panel, so your stored session was cleared. Log in again to continue.
        </div>
        <BoardButton style={{ marginTop: 12 }} onClick={reset}>BACK TO LOGIN</BoardButton>
      </PaperCard>
    </main>
  );
}
