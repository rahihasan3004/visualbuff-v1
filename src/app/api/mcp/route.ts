import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { createMcpServer } from "@/lib/mcp-server";
import { authenticateBearer } from "@/lib/tokens";
import { baseUrl } from "@/lib/config";
import { CORS_HEADERS, preflight } from "@/lib/oauth";
import { overLimit } from "@/lib/rate-limit";

export const maxDuration = 60;

function unauthorized() {
  return new Response(JSON.stringify({ error: "invalid_token", error_description: "Sign in or use an API key" }), {
    status: 401,
    headers: {
      ...CORS_HEADERS,
      "content-type": "application/json",
      "www-authenticate": `Bearer resource_metadata="${baseUrl()}/.well-known/oauth-protected-resource/api/mcp"`,
    },
  });
}

// Stateless Streamable HTTP: a fresh server per request, so it scales on serverless hosts.
async function handle(req: Request) {
  const identity = await authenticateBearer(req.headers.get("authorization"));
  if (!identity) return unauthorized();
  // Per account (API keys and sign-ins share it): a busy video session makes a few calls a minute, so this only stops runaway loops.
  if (await overLimit(`mcp:${identity.userId}`, 120, 60)) {
    return Response.json(
      { jsonrpc: "2.0", id: null, error: { code: -32000, message: "Too many requests from this account. Wait a minute, then try again." } },
      { status: 429, headers: { ...CORS_HEADERS, "retry-after": "60" } },
    );
  }

  const server = await createMcpServer(identity.userId);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  const res = await transport.handleRequest(req, {
    authInfo: { token: "", clientId: identity.clientId ?? "api-key", scopes: ["mcp"], extra: { userId: identity.userId } },
  });
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(CORS_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, headers });
}

// Stateless server sends no notifications. A GET would open an empty event stream that hangs until the 60 s
// timeout and the client reconnects forever, burning function time. The MCP spec lets servers answer 405 instead.
const notAllowed = () => new Response(null, { status: 405, headers: { ...CORS_HEADERS, allow: "POST, OPTIONS" } });

export const POST = handle;
export const GET = notAllowed;
export const DELETE = notAllowed;
export const OPTIONS = preflight;
