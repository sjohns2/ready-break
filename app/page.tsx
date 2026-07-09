"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function HomeRedirect() {
  const router = useRouter();
  useEffect(() => {
    const id =
      typeof window !== "undefined" ? localStorage.getItem("contestantId") : null;
    if (id) router.replace("/dashboard");
    else router.replace("/join");
  }, [router]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center px-4">
      <p className="text-sm text-muted-foreground">Loading…</p>
    </main>
  );
}
