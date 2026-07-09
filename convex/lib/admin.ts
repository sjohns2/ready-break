// Phase 03 admin-layer helpers per ADR 0006 + ADR 0001.
//   * assertAdmin(ctx, adminId)            — verifies the admin row still exists.
//   * assertAdminWithPassword(...)         — additionally re-checks the password.
//   * appendActivity(ctx, actorAdminId, action, target?) — append to adminActivity.
//
// These helpers accept Convex's full mutation ctx (via `convex/server`'s
// `GenericMutationCtx`) so they can be invoked from any Convex mutation
// without re-importing the broader server namespace.

import { ConvexError } from "convex/values";
import type { Id } from "../_generated/dataModel";
import type { GenericMutationCtx } from "convex/server";
import type { DataModel } from "../_generated/dataModel";

export type AdminRow = {
  _id: Id<"admins">;
  _creationTime: number;
  username: string;
  displayName: string;
  passwordHash: string;
};

export type AdminCtx = GenericMutationCtx<DataModel>;

export async function assertAdmin(
  ctx: AdminCtx,
  adminId: Id<"admins">,
): Promise<AdminRow> {
  const row = (await ctx.db.get(adminId)) as AdminRow | null;
  if (!row) throw new ConvexError("Admin not found.");
  return row;
}

export async function assertAdminWithPassword(
  ctx: AdminCtx,
  adminId: Id<"admins">,
  password: string,
  verifyPassword: (plain: string, stored: string) => Promise<boolean>,
): Promise<AdminRow> {
  const row = (await assertAdmin(ctx, adminId));
  const ok = await verifyPassword(password, row.passwordHash);
  if (!ok) throw new ConvexError("Wrong password.");
  return row;
}

export async function appendActivity(
  ctx: AdminCtx,
  actorAdminId: Id<"admins">,
  action: string,
  target?: string,
): Promise<void> {
  await ctx.db.insert("adminActivity", {
    actorAdminId,
    action,
    target,
    at: Date.now(),
  });
}