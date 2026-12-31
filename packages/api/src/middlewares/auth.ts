/**
 * Authentication middleware
 *
 * Tokens are only accepted from the `Authorization: Bearer …` header.
 * Query-string tokens (`?token=…`) are intentionally not supported: URLs
 * end up in browser history, proxies, and logs, where a credential would
 * leak. No route in this repo needs a query token — the streaming AI
 * routes are POSTs with headers, agent WebSockets belong to the agent
 * worker (not this middleware), and the mobile ZIP download sends the
 * token via `expo-file-system` download headers.
 *
 * This middleware must never log the token, the raw request URL, or the
 * verification error (which can echo request data).
 */

import { createMiddleware } from "hono/factory";
import { verify } from "hono/jwt";

import type { AppContext } from "../types.js";

/** JWT payload structure */
interface JwtPayload {
  sub: string;
  role: string;
  exp: number;
}

/** Auth middleware */
export const authMiddleware = createMiddleware<AppContext>(async (c, next) => {
  const authHeader = c.req.header("Authorization");
  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.slice("Bearer ".length).trim()
    : "";

  if (!token) {
    return c.json(
      {
        success: false,
        error: { code: "AUTH_UNAUTHORIZED", message: "Unauthorized" },
      },
      401,
    );
  }

  const secret = c.env.JWT_SECRET;
  if (!secret) {
    console.error("[Auth Middleware] JWT_SECRET is not configured");
    return c.json(
      {
        success: false,
        error: {
          code: "AUTH_CONFIG_ERROR",
          message: "Server configuration error",
        },
      },
      500,
    );
  }

  try {
    const payload = (await verify(
      token,
      secret,
      "HS256",
    )) as unknown as JwtPayload;
    c.set("userId", payload.sub);
    c.set("userRole", payload.role);
    return await next();
  } catch {
    return c.json(
      {
        success: false,
        error: { code: "AUTH_INVALID_TOKEN", message: "Invalid token" },
      },
      401,
    );
  }
});
