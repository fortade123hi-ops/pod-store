import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authenticateMcpRequest } from "@/lib/mcp/auth";
import { createMcpServer } from "@/lib/mcp/server";
import { checkMcpAuthFailureRateLimit } from "@/lib/security/rate-limit";

/**
 * Stateless Streamable HTTP MCP endpoint for managing the store from AI apps
 * (Claude Desktop, Cursor, ...).
 *
 * Auth: `Authorization: Bearer <MCP_API_KEY>` (preferred), `x-api-key`, or
 * `?key=<MCP_API_KEY>`. Each POST creates a fresh MCP server + transport and
 * answers with plain JSON (`enableJsonResponse`) so it works on serverless /
 * long-running Node hosts without sticky sessions.
 */

const NO_STORE = { "Cache-Control": "no-store" };

function jsonError(
  status: number,
  message: string,
  extraHeaders?: Record<string, string>,
): Response {
  return Response.json(
    { error: message },
    { status, headers: { ...NO_STORE, ...extraHeaders } },
  );
}

export async function POST(request: Request): Promise<Response> {
  const auth = authenticateMcpRequest(request);

  if (!auth.ok) {
    if (auth.reason === "not_configured") {
      console.error("[mcp] MCP_API_KEY is not set; refusing request.");
      return jsonError(503, "MCP endpoint is not configured.");
    }
    const limit = await checkMcpAuthFailureRateLimit(request.headers);
    if (!limit.allowed) {
      return jsonError(
        429,
        "Too many failed authentication attempts. Please try again later.",
        {
          "Retry-After": String(limit.retryAfterSeconds),
          "WWW-Authenticate": 'Bearer realm="stylek-mcp"',
        },
      );
    }
    return jsonError(401, "Unauthorized: missing or invalid API key.", {
      "WWW-Authenticate": 'Bearer realm="stylek-mcp"',
    });
  }

  const server = createMcpServer();
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    const response = await transport.handleRequest(request);
    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (error) {
    console.error(
      "[mcp] request failed:",
      error instanceof Error ? error.message : error,
    );
    return Response.json(
      {
        jsonrpc: "2.0",
        error: { code: -32603, message: "Internal server error." },
        id: null,
      },
      { status: 500, headers: NO_STORE },
    );
  } finally {
    try {
      await server.close();
    } catch {
      // The transport may already be closed after an aborted request.
    }
  }
}

function methodNotAllowed(): Response {
  return jsonError(405, "Method Not Allowed: send MCP requests with POST.", {
    Allow: "POST",
  });
}

export function GET(): Response {
  return methodNotAllowed();
}

export function DELETE(): Response {
  return methodNotAllowed();
}
