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
import type * as huddles from "../huddles.js";
import type * as shoutouts from "../shoutouts.js";
import type * as trivia from "../trivia.js";
import type * as lib_admin from "../lib/admin.js";
import type * as lib_crypto from "../lib/crypto.js";
import type * as lib_employee from "../lib/employee.js";
import type * as lib_huddle from "../lib/huddle.js";
import type * as lib_pin from "../lib/pin.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  admin: typeof admin;
  huddles: typeof huddles;
  shoutouts: typeof shoutouts;
  trivia: typeof trivia;
  "lib/admin": typeof lib_admin;
  "lib/crypto": typeof lib_crypto;
  "lib/employee": typeof lib_employee;
  "lib/huddle": typeof lib_huddle;
  "lib/pin": typeof lib_pin;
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
