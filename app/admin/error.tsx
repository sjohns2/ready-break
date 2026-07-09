"use client";

// Route-level error boundary for /admin. The panel's queries throw when
// `localStorage.adminId` goes stale (admin row deleted, or a leftover id
// from another deployment fails `v.id("admins")` validation) — without this
// boundary that bricks the page with no way back. Recovery: drop the stored
// session and re-render the segment, which lands on the login form.

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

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
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <h1 className="text-xl font-semibold tracking-tight">Admin session reset</h1>
      <p className="text-sm text-muted-foreground">
        Something went wrong loading the admin panel, so your stored session
        was cleared. Log in again to continue.
      </p>
      <Button onClick={reset} className="rounded-2xl font-display font-semibold">
        Back to login
      </Button>
    </main>
  );
}
