import http from "node:http";
import type { AddressInfo } from "node:net";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { LoadedQakitRuntime } from "@qakit-pw/core";
import { createQakitMcpServer } from "./server.js";
import { McpSessionStore } from "./session-store.js";

export interface McpHttpServerHandle {
  readonly url: string;
  readonly port: number;
  close(): Promise<void>;
}

function isAllowedLocalhostRequest(req: http.IncomingMessage, port: number): boolean {
  const host = (req.headers.host ?? "").toLowerCase();
  const allowedHosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`]);
  if (host && !allowedHosts.has(host)) return false;

  const origin = req.headers.origin;
  if (origin) {
    try {
      const parsed = new URL(origin);
      if (parsed.hostname !== "127.0.0.1" && parsed.hostname !== "localhost") {
        return false;
      }
    } catch {
      return false;
    }
  }

  const fetchSite = req.headers["sec-fetch-site"];
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "none") {
    return false;
  }
  return true;
}

/**
 * Starts a local/offline Streamable HTTP MCP server bound strictly to `127.0.0.1`
 * with a shared `McpSessionStore` so live browser recording sessions persist across
 * HTTP requests, plus localhost Host/Origin/Sec-Fetch-Site protection against DNS rebinding/CSRF.
 */
export async function startQakitMcpHttpServer(
  runtime: LoadedQakitRuntime,
  options: { port?: number } = {},
): Promise<McpHttpServerHandle> {
  const requestedPort = options.port ?? 4330;
  const sharedSessions = new McpSessionStore(runtime);
  let actualPort = requestedPort;

  const httpServer = http.createServer(async (req, res) => {
    if (!isAllowedLocalhostRequest(req, actualPort)) {
      res.writeHead(403, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Forbidden: localhost requests only." }));
      return;
    }

    const urlPath = (req.url ?? "/").split("?")[0];
    if (urlPath !== "/mcp") {
      if (req.method === "GET" && urlPath === "/health") {
        res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ ok: true, transport: "streamable-http", endpoint: "/mcp" }));
        return;
      }
      res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Not found. Connect your MCP client to /mcp." }));
      return;
    }

    const { server } = createQakitMcpServer(runtime, sharedSessions);
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
    });

    res.on("close", () => {
      void Promise.allSettled([transport.close(), server.close()]);
    });

    try {
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (err) {
      if (!res.headersSent) {
        res.writeHead(500, { "content-type": "application/json; charset=utf-8" });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once("error", reject);
    httpServer.listen(requestedPort, "127.0.0.1", () => resolve());
  });

  const addr = httpServer.address() as AddressInfo;
  actualPort = addr.port;
  return {
    url: `http://127.0.0.1:${actualPort}/mcp`,
    port: actualPort,
    async close() {
      await sharedSessions.closeAll();
      await new Promise<void>((resolve) => httpServer.close(() => resolve()));
    },
  };
}
