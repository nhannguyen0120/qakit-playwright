import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { resolveSafePath } from "../security/path-guard.js";
import { defineAction } from "./define-action.js";
import type { ActionDefinition, ApiRequestOptions } from "./types.js";

function getByDotPath(obj: unknown, dotPath: string): unknown {
  return dotPath.split(".").reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined || typeof acc !== "object") return undefined;
    if (!Object.hasOwn(acc as object, key)) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/**
 * Lightweight safe JSONPath evaluator supporting `$.a.b[0].c`, `$.items[*].id`, and `$..key`.
 */
function evalJsonPath(root: unknown, expr: string): unknown {
  const clean = expr.trim();
  if (!clean.startsWith("$")) return getByDotPath(root, clean);
  if (clean.startsWith("$..")) {
    const key = clean.slice(3).trim();
    const results: unknown[] = [];
    const walk = (node: unknown) => {
      if (node === null || typeof node !== "object") return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const rec = node as Record<string, unknown>;
      if (Object.hasOwn(rec, key)) results.push(rec[key]);
      for (const v of Object.values(rec)) walk(v);
    };
    walk(root);
    return results;
  }
  const tokens: Array<string | number | "*"> = [];
  const rest = clean.slice(1);
  if (rest.length === 0) return root;
  const tokenRe = /\.([a-zA-Z0-9_-]+)|\[(\d+|\*|["'][^"']+["'])\]/g;
  let m: RegExpExecArray | null = tokenRe.exec(rest);
  let consumed = 0;
  while (m) {
    if (m.index !== consumed) return undefined;
    consumed = m.index + m[0].length;
    if (m[1] !== undefined) tokens.push(m[1]);
    else if (m[2] === "*") tokens.push("*");
    else if (m[2] !== undefined) {
      const raw = m[2];
      tokens.push(raw.startsWith('"') || raw.startsWith("'") ? raw.slice(1, -1) : Number(raw));
    }
    m = tokenRe.exec(rest);
  }
  if (consumed !== rest.length || tokens.length === 0) return undefined;
  let current: unknown[] = [root];
  for (const tok of tokens) {
    const next: unknown[] = [];
    for (const node of current) {
      if (node === null || typeof node !== "object") continue;
      if (tok === "*") {
        if (Array.isArray(node)) next.push(...node);
        else next.push(...Object.values(node as Record<string, unknown>));
      } else if (typeof tok === "number") {
        if (Array.isArray(node) && tok < node.length) next.push(node[tok]);
      } else if (!Array.isArray(node) && Object.hasOwn(node, tok)) {
        next.push((node as Record<string, unknown>)[tok]);
      }
    }
    current = next;
  }
  if (tokens.includes("*")) return current;
  return current.length === 0 ? undefined : current[0];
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
        method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]),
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
        multipart: z
          .record(
            z.string(),
            z.union([
              z.string(),
              z.number(),
              z.boolean(),
              z.object({
                filePath: z.string().min(1),
                name: z.string().optional(),
                mimeType: z.string().optional(),
              }),
            ]),
          )
          .optional(),
        maxRedirects: z.number().int().min(0).max(20).optional(),
        timeoutMs: z.number().int().positive().optional(),
        failOnStatusCode: z.boolean().optional(),
        ignoreHTTPSErrors: z.boolean().optional(),
        clientCertificates: z
          .array(
            z.object({
              origin: z.string().min(1),
              certPath: z.string().optional(),
              keyPath: z.string().optional(),
              pfxPath: z.string().optional(),
              passphrase: z.string().optional(),
            }),
          )
          .optional(),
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
        const root = ctx.workspaceRoot ?? process.cwd();
        let resolvedMultipart: ApiRequestOptions["multipart"];
        if (input.multipart) {
          resolvedMultipart = {};
          for (const [field, val] of Object.entries(input.multipart)) {
            if (typeof val === "object" && val !== null && "filePath" in val) {
              const safeFile = resolveSafePath(root, val.filePath);
              const buf = await fs.readFile(safeFile);
              resolvedMultipart[field] = {
                name: val.name ?? path.basename(safeFile),
                mimeType: val.mimeType ?? "application/octet-stream",
                buffer: buf,
              };
            } else {
              resolvedMultipart[field] = val;
            }
          }
        }
        const resolvedCerts = input.clientCertificates?.map((c) => ({
          ...c,
          ...(c.certPath ? { certPath: resolveSafePath(root, c.certPath) } : {}),
          ...(c.keyPath ? { keyPath: resolveSafePath(root, c.keyPath) } : {}),
          ...(c.pfxPath ? { pfxPath: resolveSafePath(root, c.pfxPath) } : {}),
        }));
        const res = await ctx.api.request({
          method: input.method,
          url: resolvedUrl,
          params: input.params,
          body: input.body,
          form: input.form,
          multipart: resolvedMultipart,
          maxRedirects: input.maxRedirects,
          timeoutMs: input.timeoutMs,
          failOnStatusCode: input.failOnStatusCode,
          ignoreHTTPSErrors: input.ignoreHTTPSErrors,
          clientCertificates: resolvedCerts,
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
      description:
        "Assert the HTTP status code of the last Playwright API response (exact, array, or '2xx' range)",
      inputSchema: z.object({
        expected: z.union([
          z.number().int(),
          z.array(z.number().int()).min(1),
          z.string().regex(/^[1-5]xx$/i),
        ]),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.assertStatus".',
          );
        }
        const ok =
          typeof input.expected === "number"
            ? last.status === input.expected
            : Array.isArray(input.expected)
              ? input.expected.includes(last.status)
              : Math.floor(last.status / 100) === Number(input.expected[0]);
        if (!ok) {
          throw new Error(
            `API status assertion failed: expected ${JSON.stringify(input.expected)}, got ${last.status}.`,
          );
        }
        return { status: last.status };
      },
    }),
    defineAction({
      id: "api.extract",
      scope: "global",
      description:
        "Extract a value from the last API JSON response via JSONPath (e.g. $.items[0].id) into $vars",
      inputSchema: z.object({
        path: z.string().min(1),
        saveAs: z
          .string()
          .min(1)
          .refine((s) => !["__proto__", "constructor", "prototype"].includes(s), {
            message: "Reserved identifier cannot be used as saveAs.",
          }),
        required: z.boolean().default(true),
      }),
      async run(ctx, input) {
        const last = ctx.api.getLastResponse();
        if (!last) {
          throw new Error(
            'No previous API response found. Hint: run "api.request" before "api.extract".',
          );
        }
        const extracted = evalJsonPath(last.body, input.path);
        if (input.required && extracted === undefined) {
          throw new Error(`api.extract: JSONPath "${input.path}" matched nothing.`);
        }
        ctx.vars[input.saveAs] = extracted;
        return { [input.saveAs]: extracted };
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
