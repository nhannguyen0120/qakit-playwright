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
        pathParams: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
        params: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        headers: z.record(z.string(), z.string()).optional(),
        auth: z
          .object({
            type: z.enum(["none", "bearer", "basic", "apikey"]),
            token: z.string().optional(),
            username: z.string().optional(),
            password: z.string().optional(),
            headerName: z.string().optional(),
            value: z.string().optional(),
          })
          .optional(),
        body: z.unknown().optional(),
        form: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        multipart: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
        maxRedirects: z.number().int().min(0).max(20).optional(),
        timeoutMs: z.number().int().positive().optional(),
      }),
      async run(ctx, input) {
        let resolvedUrl = input.url;
        if (input.pathParams) {
          for (const [key, val] of Object.entries(input.pathParams)) {
            const encoded = encodeURIComponent(String(val));
            resolvedUrl = resolvedUrl
              .replaceAll(`{${key}}`, encoded)
              .replace(
                new RegExp(`:${key.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\$&")}(?=/|$|\\?)`, "g"),
                encoded,
              );
          }
        }
        const mergedHeaders: Record<string, string> = { ...(input.headers ?? {}) };
        if (input.auth && input.auth.type !== "none") {
          if (input.auth.type === "bearer" && input.auth.token) {
            mergedHeaders.Authorization ??= `Bearer ${input.auth.token}`;
          } else if (input.auth.type === "basic" && input.auth.username !== undefined) {
            const creds = Buffer.from(
              `${input.auth.username}:${input.auth.password ?? ""}`,
            ).toString("base64");
            mergedHeaders.Authorization ??= `Basic ${creds}`;
          } else if (input.auth.type === "apikey" && input.auth.value) {
            mergedHeaders[input.auth.headerName?.trim() || "X-Api-Key"] ??= input.auth.value;
          }
        }
        const res = await ctx.api.request({
          ...input,
          url: resolvedUrl,
          ...(Object.keys(mergedHeaders).length > 0 ? { headers: mergedHeaders } : {}),
        });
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
      description:
        "Assert a dot-path field inside the last JSON API response body (equals, contains, regex, exists, or length)",
      inputSchema: z.object({
        path: z.string().min(1),
        expected: z.unknown().optional(),
        match: z
          .enum(["equals", "contains", "regex", "exists", "length"])
          .optional()
          .default("equals"),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertJsonPath".',
          );
        }
        const actual = getByDotPath(last.body, input.path);
        const mode = input.match ?? "equals";
        if (mode === "exists") {
          if (actual === undefined) {
            throw new Error(
              `API JSON assertion failed at "${input.path}": expected field to exist.`,
            );
          }
        } else if (mode === "contains") {
          const needle = String(input.expected ?? "");
          const hay = typeof actual === "string" ? actual : JSON.stringify(actual ?? "");
          if (!hay.includes(needle)) {
            throw new Error(
              `API JSON assertion failed at "${input.path}": expected to contain "${needle}", got ${JSON.stringify(actual)}.`,
            );
          }
        } else if (mode === "regex") {
          const re = new RegExp(String(input.expected ?? ""));
          if (!re.test(String(actual ?? ""))) {
            throw new Error(
              `API JSON assertion failed at "${input.path}": "${String(actual)}" did not match /${re.source}/.`,
            );
          }
        } else if (mode === "length") {
          const len = Array.isArray(actual) || typeof actual === "string" ? actual.length : -1;
          if (len !== Number(input.expected)) {
            throw new Error(
              `API JSON assertion failed at "${input.path}": expected length ${input.expected}, got ${len}.`,
            );
          }
        } else if (JSON.stringify(actual) !== JSON.stringify(input.expected)) {
          throw new Error(
            `API JSON assertion failed at "${input.path}": expected ${JSON.stringify(input.expected)}, got ${JSON.stringify(actual)}.`,
          );
        }
        return { path: input.path, value: actual };
      },
    }),
    defineAction({
      id: "api.assertBodyContains",
      scope: "global",
      description: "Assert that the raw response body text includes an expected substring",
      inputSchema: z.object({
        expected: z.string().min(1),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertBodyContains".',
          );
        }
        if (!last.rawText.includes(input.expected)) {
          throw new Error(
            `API body assertion failed: expected response body to contain "${input.expected}".`,
          );
        }
        return { matched: true };
      },
    }),
  ];
}
