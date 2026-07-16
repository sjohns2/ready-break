"use client";

import { useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";

type Activity = {
  _id: string;
  actorAdminId: string;
  action: string;
  target?: string;
  at: number;
};

export function RecentActivity({ limit = 25 }: { limit?: number }) {
  const rows = useQuery(api.admin.getRecentActivity, { limit });

  if (!rows) return <p style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>Loading…</p>;
  if (rows.length === 0) {
    return <p style={{ font: "var(--text-sub)", color: "var(--text-muted)" }}>No manager actions yet.</p>;
  }

  return (
    <ul style={{ display: "flex", flexDirection: "column", gap: 4, listStyle: "none", margin: 0, padding: 0 }}>
      {rows.map((r: Activity) => (
        <li key={r._id} style={{ display: "flex", gap: 8, font: "var(--text-sub)", fontSize: 12 }}>
          <span style={{ color: "var(--text-muted)", fontFamily: "ui-monospace, monospace" }}>
            {new Date(r.at).toLocaleString("en-US", { hour: "numeric", minute: "2-digit", month: "short", day: "numeric" })}
          </span>
          <span>
            {r.action}
            {r.target ? ` · ${r.target}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
