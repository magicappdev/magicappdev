/**
 * Hono app configuration
 */

import { createDatabase } from "@magicappdev/database";
import { Hono } from "hono";
import { cors } from "hono/cors";

import { authMiddleware } from "./middlewares/auth.js";
import { rateLimitMiddleware } from "./middlewares/rate-limit.js";
import { requestLoggerMiddleware } from "./middlewares/request-logger.js";
import { adminRoutes } from "./routes/admin.js";
import { aiKeysRoutes } from "./routes/ai-keys.js";
import { aiRoutes } from "./routes/ai.js";
import { analyticsRoutes } from "./routes/analytics.js";
import { authRoutes } from "./routes/auth.js";
import { chatContextRoutes } from "./routes/chat-context.js";
import { exportRoutes } from "./routes/export.js";
import { githubRoutes } from "./routes/github.js";
import { projectFilesRoutes } from "./routes/project-files.js";
import { projectsRoutes } from "./routes/projects.js";
import { publicShareRoutes } from "./routes/public-share.js";
import { searchRoutes } from "./routes/search.js";
import { ticketsRoutes } from "./routes/tickets.js";
import type { AppContext } from "./types.js";

/** Create the Hono app */
export function createApp() {
  const app = new Hono<AppContext>();

  // CORS middleware
  app.use(
    "*",
    cors({
      origin: origin => {
        const allowedOrigins = [
          "http://localhost:3000",
          "http://localhost:3100",
          "http://localhost:8100",
          "https://app.magicappdev.workers.dev",
          "capacitor://localhost",
          "http://localhost",
        ];

        if (!origin) return allowedOrigins[3];

        if (
          allowedOrigins.includes(origin) ||
          origin.endsWith(".magicappdev.workers.dev")
        ) {
          return origin;
        }

        return "null";
      },
      allowMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowHeaders: ["Content-Type", "Authorization", "X-API-Key"],
      credentials: true,
      maxAge: 86400,
    }),
  );

  // Rate limiting (skipped for /, /health, and OPTIONS in middleware)
  app.use("*", rateLimitMiddleware);

  // Structured request logging middleware
  app.use("*", requestLoggerMiddleware);

  // Database middleware - initialize database client
  app.use("*", async (c, next) => {
    const db = createDatabase(c.env.DB);
    c.set("db", db);
    await next();
  });

  // Health check
  app.get("/", c => {
    return c.json({
      name: "MagicAppDev API",
      version: "0.0.1",
      status: "ok",
      environment: c.env.ENVIRONMENT,
    });
  });

  app.get("/health", c => {
    return c.json({ status: "healthy" });
  });

  // Auth routes
  app.use("/auth/me", authMiddleware);
  app.use("/auth/accounts", authMiddleware);
  app.use("/auth/accounts/*", authMiddleware);
  app.use("/auth/api-keys", authMiddleware);
  app.use("/auth/api-keys/*", authMiddleware);
  app.use("/auth/profile", authMiddleware);
  app.use("/auth/change-password", authMiddleware);
  app.use("/auth/account", authMiddleware);
  app.use("/auth/link/*", authMiddleware);
  app.route("/auth", authRoutes);

  // Public read-only project sharing. Mounted before the authenticated
  // /projects routes: the (hashed) share token is the only credential and
  // the response is an allow-listed, secret-free snapshot.
  app.route("/public/share", publicShareRoutes);

  // Protected routes
  app.use("/projects*", authMiddleware);
  app.route("/projects", projectsRoutes);
  app.route("/projects", projectFilesRoutes);
  app.route("/projects", exportRoutes);

  app.use("/chat*", authMiddleware);
  app.route("/chat", chatContextRoutes);

  app.use("/search*", authMiddleware);
  app.route("/search", searchRoutes);

  app.use("/ai*", authMiddleware);
  app.route("/ai", aiRoutes);

  app.use("/ai-keys*", authMiddleware);
  app.route("/ai-keys", aiKeysRoutes);

  app.use("/tickets*", authMiddleware);
  app.route("/tickets", ticketsRoutes);

  app.use("/admin*", authMiddleware);
  app.route("/admin", adminRoutes);

  app.use("/analytics*", authMiddleware);
  app.route("/analytics", analyticsRoutes);

  app.use("/github*", authMiddleware);
  app.route("/github", githubRoutes);

  // Public routes
  // The former contact form only logged submissions and pretended they were
  // delivered — no message ever reached a human. It is removed; the web
  // contact page now links to the real channels (e-mail and GitHub Issues).
  // This explicit 410 keeps stale clients from receiving a fake success.
  // See apps/web/src/pages/contact/page.tsx.
  app.post("/contact", c =>
    c.json(
      {
        success: false,
        error: {
          code: "CONTACT_FORM_REMOVED",
          message:
            "The contact form was removed. Please use the contact page for e-mail and GitHub Issues links.",
        },
      },
      410,
    ),
  );

  // Error handling
  app.onError((err, c) => {
    console.error("API Error:", err);
    return c.json(
      {
        success: false,
        error: {
          code: "INTERNAL_ERROR",
          message: err.message || "An internal error occurred",
          stack: c.env.ENVIRONMENT === "development" ? err.stack : undefined,
        },
      },
      500,
    );
  });

  // 404 handler
  app.notFound(c => {
    return c.json(
      {
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "The requested resource was not found",
        },
      },
      404,
    );
  });

  return app;
}
