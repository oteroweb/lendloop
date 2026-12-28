/* eslint-disable */
/**
 * Generated API types for Convex.
 * Automatically regenerated when you run `npx convex dev`.
 */
import type { ApiFromModules, FilterApi, FunctionReference } from "convex/server";
import type * as automation from "../automation";
import type * as loans from "../loans";
import type * as tools from "../tools";
import type * as users from "../users";

declare const fullApi: ApiFromModules<{
  automation: typeof automation;
  loans: typeof loans;
  tools: typeof tools;
  users: typeof users;
}>;

export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;
