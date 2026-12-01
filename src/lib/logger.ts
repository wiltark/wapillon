import { NextRequest, NextResponse } from "next/server";

type Handler = (req: NextRequest, ctx?: unknown) => Promise<NextResponse> | NextResponse;

function icon(status: number) {
  if (status >= 500) return "❌";
  if (status >= 400) return "⚠️";
  return "✅";
}

/**
 * Fields that never reach the logs: credentials, the security-question answer,
 * the 2FA token and keys, device ids, and any token the client sends back.
 */
const SECRET_KEYS = new Set([
  "password",
  "motdepasse",
  "answer",
  "twofatoken",
  "token",
  "uuid",
  "cn",
  "cv",
]);

const MAX_LOGGED = 400;

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SECRET_KEYS.has(k.toLowerCase()) ? "***" : redact(v),
      ])
    );
  }
  return value;
}

/**
 * What of the request body is safe to log. Only JSON bodies are read at all —
 * an upload is never pulled into memory as text — and secrets are masked.
 */
async function loggableBody(req: NextRequest): Promise<string> {
  const type = req.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    const size = req.headers.get("content-length");
    return type ? `[${type.split(";")[0]}${size ? `, ${size} octets` : ""}]` : "";
  }
  try {
    const text = await req.clone().text();
    if (!text) return "";
    const safe = JSON.stringify(redact(JSON.parse(text)));
    return safe.length > MAX_LOGGED ? `${safe.slice(0, MAX_LOGGED)}…` : safe;
  } catch {
    return "[JSON illisible]";
  }
}

export function withLog(handler: Handler): Handler {
  return async (req, ctx) => {
    const start  = Date.now();
    const method = req.method;
    const path   = req.nextUrl.pathname + req.nextUrl.search;

    const body = ["POST", "PUT", "PATCH"].includes(method) ? await loggableBody(req) : "";

    let res: NextResponse;
    try {
      res = await handler(req, ctx) as NextResponse;
    } catch (err) {
      const ms = Date.now() - start;
      console.error(`❌ [api] ${method} ${path} → 500 (${ms}ms)`, err);
      throw err;
    }

    const ms     = Date.now() - start;
    const status = res.status;
    const prefix = `${icon(status)} [api] ${method} ${path} → ${status} (${ms}ms)`;

    if (status >= 400) {
      // Error responses are our own short messages, safe to log in full.
      try {
        const payload = await res.clone().json();
        console.error(prefix, body ? `| body: ${body}` : "", "| res:", JSON.stringify(payload));
      } catch {
        console.error(prefix, body ? `| body: ${body}` : "");
      }
    } else {
      console.log(prefix, body ? `| body: ${body}` : "");
    }

    return res;
  };
}
