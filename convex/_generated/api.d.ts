/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as admin from "../admin.js";
import type * as leaderboard from "../leaderboard.js";
import type * as lib_admin from "../lib/admin.js";
import type * as lib_bracket from "../lib/bracket.js";
import type * as lib_bracketCascade from "../lib/bracketCascade.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_migrate from "../lib/migrate.js";
import type * as lib_pin from "../lib/pin.js";
import type * as lib_schedule from "../lib/schedule.js";
import type * as lib_scoring from "../lib/scoring.js";
import type * as lib_validators from "../lib/validators.js";
import type * as ops from "../ops.js";
import type * as picks from "../picks.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  admin: typeof admin;
  leaderboard: typeof leaderboard;
  "lib/admin": typeof lib_admin;
  "lib/bracket": typeof lib_bracket;
  "lib/bracketCascade": typeof lib_bracketCascade;
  "lib/crypto": typeof lib_crypto;
  "lib/migrate": typeof lib_migrate;
  "lib/pin": typeof lib_pin;
  "lib/schedule": typeof lib_schedule;
  "lib/scoring": typeof lib_scoring;
  "lib/validators": typeof lib_validators;
  ops: typeof ops;
  picks: typeof picks;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
