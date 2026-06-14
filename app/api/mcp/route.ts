/**
 * MCP Streamable HTTP endpoint, wired through mcp-handler@1.1.0.
 *
 * The actual installed API (verified against node_modules/mcp-handler's
 * README + dist/index.d.ts) is `createMcpHandler(initializeServer, server
 * options, config)` where `initializeServer(server)` registers tools via
 * `server.registerTool(name, { description, inputSchema }, cb)` and
 * `inputSchema` is a ZodRawShape (a plain object of zod types), not a
 * z.object. Our tool defs in lib/mcp/tools.ts keep a z.object as the source of
 * truth, so we pass its `.shape` here.
 *
 * Auth: if MCP_BEARER_TOKEN is set we reject requests without a matching
 * `Authorization: Bearer <token>` header (401). Unset = open, zero-friction
 * for reviewers — the demo data is non-sensitive by design.
 *
 * Runtime: forced to Node (libsql/file DB cannot run on the edge), maxDuration
 * 60s for Vercel.
 */

import { createMcpHandler } from "mcp-handler";
import { config } from "@/lib/env";
import { tools } from "@/lib/mcp/tools";
import { rateLimit } from "@/lib/api/http";

export const runtime = "nodejs";
export const maxDuration = 60;

const mcpHandler = createMcpHandler(
  (server) => {
    for (const tool of tools) {
      server.registerTool(
        tool.name,
        {
          description: tool.description,
          inputSchema: tool.inputSchema.shape,
        },
        async (input: unknown) => {
          const result = await tool.handler(input);
          return {
            content: [
              { type: "text" as const, text: JSON.stringify(result) },
            ],
          };
        },
      );
    }
  },
  { serverInfo: { name: "research-loop", version: "1.0.0" } },
  { basePath: "/api", maxDuration: 60, verboseLogs: false },
);

/**
 * Optional bearer-token gate. Wraps the mcp-handler so unauthorized requests
 * are rejected before they reach the transport. No-op when the token is unset.
 */
function withBearerAuth(
  handler: (req: Request) => Promise<Response>,
): (req: Request) => Promise<Response> {
  return async (req: Request) => {
    const limited = rateLimit(req);
    if (limited) return limited;

    const token = config.mcpBearerToken();
    if (token) {
      const auth = req.headers.get("authorization") ?? "";
      if (auth !== `Bearer ${token}`) {
        return new Response(
          JSON.stringify({ error: "unauthorized" }),
          { status: 401, headers: { "content-type": "application/json" } },
        );
      }
    }
    return handler(req);
  };
}

const handler = withBearerAuth(mcpHandler);

export { handler as GET, handler as POST, handler as DELETE };
