import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { createRuntimeFromConfig, runTestFile } from "@qakit-pw/core";
import { afterEach, describe, expect, it } from "vitest";
import { createSecurityActions } from "../src/index.js";

const servers: http.Server[] = [];
const tempDirs: string[] = [];

afterEach(async () => {
  while (servers.length > 0) {
    await new Promise<void>((resolve) => servers.pop()?.close(() => resolve()));
  }
  while (tempDirs.length > 0) {
    await fs.rm(tempDirs.pop()!, { recursive: true, force: true });
  }
});

async function startTestServer(): Promise<string> {
  const srv = http.createServer((req, res) => {
    if (req.url === "/secure") {
      res.writeHead(200, {
        "content-type": "text/plain",
        "content-security-policy": "default-src 'self'; frame-ancestors 'none'",
        "x-content-type-options": "nosniff",
        "referrer-policy": "no-referrer",
        "set-cookie": ["sid=abc; HttpOnly; SameSite=Strict", "pref=1; HttpOnly; SameSite=Lax"],
      });
      res.end("ok");
      return;
    }
    if (req.url === "/bad-cors") {
      res.writeHead(200, {
        "access-control-allow-origin": String(req.headers.origin ?? "*"),
        "access-control-allow-credentials": "true",
      });
      res.end("bad");
      return;
    }
    res.writeHead(200, { "x-powered-by": "Express" });
    res.end("insecure");
  });
  servers.push(srv);
  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  return `http://127.0.0.1:${(srv.address() as { port: number }).port}`;
}

describe("@qakit-pw/security plugin", () => {
  it("audits headers, multi-value cookies, CORS, and Nuclei findings while blocking intrusive tags & flag injection", async () => {
    const baseUrl = await startTestServer();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "qakit-sec-plugin-"));
    tempDirs.push(dir);

    const actions = createSecurityActions({
      runNuclei: async () => [{ templateId: "http-missing-hsts", name: "HSTS", severity: "low" }],
    });

    const runtime = createRuntimeFromConfig(
      { apps: { api: { baseUrl } }, actions },
      path.join(dir, "qakit.config.ts"),
    );

    const passYaml = path.join(dir, "pass.yaml");
    await fs.writeFile(
      passYaml,
      `name: "Secure Endpoint Checks"
app: "api"
steps:
  - action: "security.auditHeaders"
    with: { path: "/secure" }
  - action: "security.auditCookies"
    with: { path: "/secure" }
  - action: "security.auditCors"
    with: { path: "/secure" }
  - action: "security.nucleiScan"
    with: { path: "/secure", tags: ["misconfig"], failOnSeverity: "high" }
    saveAs: "scan"
`,
      "utf8",
    );
    const passRes = await runTestFile(runtime, passYaml);
    expect(passRes.status).toBe("passed");
    expect((passRes.steps[3]?.output as { totalFindings?: number })?.totalFindings).toBe(1);

    // Unsafe CORS reflection must fail
    const corsYaml = path.join(dir, "cors.yaml");
    await fs.writeFile(
      corsYaml,
      `name: "Unsafe CORS"
app: "api"
steps:
  - action: "security.auditCors"
    with: { path: "/bad-cors" }
`,
      "utf8",
    );
    const corsRes = await runTestFile(runtime, corsYaml);
    expect(corsRes.status).toBe("failed");
    expect(corsRes.steps[0]?.error).toMatch(/unsafe Access-Control-Allow-Origin/i);

    // Destructive Nuclei tags & leading-dash flag injection must be blocked
    const badTagYaml = path.join(dir, "bad-tag.yaml");
    await fs.writeFile(
      badTagYaml,
      `name: "Blocked Nuclei Tag"
app: "api"
steps:
  - action: "security.nucleiScan"
    with: { path: "/secure", tags: ["dos"] }
`,
      "utf8",
    );
    const badTagRes = await runTestFile(runtime, badTagYaml);
    expect(badTagRes.status).toBe("failed");
    expect(badTagRes.steps[0]?.error).toMatch(/destructive\/intrusive tag/i);

    const flagYaml = path.join(dir, "flag-tag.yaml");
    await fs.writeFile(
      flagYaml,
      `name: "Blocked Flag Injection Tag"
app: "api"
steps:
  - action: "security.nucleiScan"
    with: { path: "/secure", tags: ["-config"] }
`,
      "utf8",
    );
    const flagRes = await runTestFile(runtime, flagYaml);
    expect(flagRes.status).toBe("failed");
    expect(flagRes.steps[0]?.error).toMatch(/cannot start with "-"/i);
  });
});
