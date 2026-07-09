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

  if (!rows) return <p className="text-xs text-muted-foreground">Loading…</p>;
  if (rows.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">No admin actions yet.</p>
    );
  }

  return (
    <ul className="space-y-1 text-xs">
      {rows.map((r: Activity) => (
        <li key={r._id} className="flex items-center gap-2 font-mono">
          <span className="text-muted-foreground">
            {new Date(r.at).toLocaleString("en-US", {
              hour: "numeric",
              minute: "2-digit",
              month: "short",
              day: "numeric",
            })}
          </span>
          <span className="font-sans">
            {r.action}
            {r.target ? ` · ${r.target}` : ""}
          </span>
        </li>
      ))}
    </ul>
  );
}
