import { z } from "zod";
import { defineAction } from "./define-action.js";
import type { ActionDefinition } from "./types.js";

function getByDotPath(obj: unknown, dotPath: string): unknown {
  return dotPath.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined || typeof acc !== "object") return undefined;
    if (!Object.hasOwn(acc as object, key)) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/**
 * Built-in Playwright APIRequestContext Global Actions.
 */
export function createApiGlobalActions(): ActionDefinition[] {
  return [
    defineAction({
      id: "api.request",
      scope: "global",
      description: "Send an HTTP request via Playwright APIRequestContext and store the response",
      inputSchema: z.object({
        method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"]),
        url: z.string().min(1),
        headers: z.record(z.string(), z.string()).optional(),
        params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        body: z.unknown().optional(),
        form: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        const res = await ctx.api.request(input);
        return {
          status: res.status,
          headers: res.headers,
          body: res.body,
        };
      },
    }),
    defineAction({
      id: "api.assertStatus",
      scope: "global",
      description: "Assert the HTTP status code of the last Playwright API response",
      inputSchema: z.object({
        expected: z.number().int(),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertStatus".',
          );
        }
        if (last.status !== input.expected) {
          throw new Error(
            `API status assertion failed: expected ${input.expected}, got ${last.status}.`,
          );
        }
        return { status: last.status };
      },
    }),
    defineAction({
      id: "api.assertHeader",
      scope: "global",
      description: "Assert a header value on the last Playwright API response",
      inputSchema: z.object({
        name: z.string().min(1),
        expected: z.string(),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertHeader".',
          );
        }
        const actual = last.headers[input.name.toLowerCase()];
        if (!actual?.includes(input.expected)) {
          throw new Error(
            `API header "${input.name}" mismatch: expected to include "${input.expected}", got "${actual ?? "(missing)"}".`,
          );
        }
        return { name: input.name, value: actual };
      },
    }),
    defineAction({
      id: "api.assertJsonPath",
      scope: "global",
      description: "Assert a dot-path field inside the last JSON API response body",
      inputSchema: z.object({
        path: z.string().min(1),
        expected: z.unknown(),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertJsonPath".',
          );
        }
        const actual = getByDotPath(last.body, input.path);
        if (JSON.stringify(actual) !== JSON.stringify(input.expected)) {
          throw new Error(
            `API JSON assertion failed at "${input.path}": expected ${JSON.stringify(input.expected)}, got ${JSON.stringify(actual)}.`,
          );
        }
        return { path: input.path, value: actual };
      },
    }),
  ];
}
