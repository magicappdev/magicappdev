/**
 * Projects routes
 */

import {
  and,
  desc,
  eq,
  like,
  or,
  PROJECT_STATUS,
  projects,
} from "@magicappdev/database";
import { Hono } from "hono";

import type { AppContext } from "../types.js";
import { generateShareToken, hashShareToken } from "../utils/project-share.js";

export const projectsRoutes = new Hono<AppContext>();

/** Remove server-only share secrets from a project row before returning it. */
function stripShareSecrets<T extends Record<string, unknown>>(project: T): T {
  const copy = { ...project };
  delete copy.shareTokenHash;
  return copy;
}

// List projects (supports ?search= against name/description/slug)
projectsRoutes.get("/", async c => {
  const page = parseInt(c.req.query("page") || "1");
  const limit = parseInt(c.req.query("limit") || "20");
  const offset = (page - 1) * limit;
  const search = (c.req.query("search") || "").trim();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const db = c.var.db as any;

  const userId = c.var.userId;
  const userRole = c.var.userRole;

  const scope =
    userRole === "admin" ? undefined : eq(projects.userId, userId || "");
  const where = search
    ? and(
        scope,
        or(
          like(projects.name, `%${search}%`),
          like(projects.description, `%${search}%`),
          like(projects.slug, `%${search}%`),
        ),
      )
    : scope;

  const results = await db.query.projects.findMany({
    limit,
    offset,
    orderBy: [desc(projects.updatedAt)],
    where,
  });

  // Get total count (simplified for now)
  // const total = await db.select({ count: count() }).from(projects).where(eq(projects.userId, userId));

  return c.json({
    success: true,
    data: {
      data: results.map((project: Record<string, unknown>) =>
        stripShareSecrets(project),
      ),
      pagination: {
        page,
        limit,
        total: results.length, // Placeholder
        totalPages: 1, // Placeholder
        hasMore: false,
      },
    },
  });
});

// Get project by ID
projectsRoutes.get("/:id", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const db = c.var.db;

  const project = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!project) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  // Check ownership
  if (userRole !== "admin" && project.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  return c.json({
    success: true,
    data: stripShareSecrets(project),
  });
});

// Get share status for a project (owner/admin only, never returns a token)
projectsRoutes.get("/:id/share", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const db = c.var.db;

  const project = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!project) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  if (userRole !== "admin" && project.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  return c.json({
    success: true,
    data: {
      enabled: Boolean(project.shareEnabled),
      hasShareToken: Boolean(project.shareTokenHash),
      shareTokenCreatedAt: project.shareTokenCreatedAt ?? null,
    },
  });
});

// Enable or disable the public read-only share link (opt-in, default off).
// Enabling mints a new token and returns it exactly once; disabling
// clears the stored hash so the previous link stops working immediately.
projectsRoutes.post("/:id/share", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const db = c.var.db;

  const body = await c.req.json<{ enabled?: unknown }>().catch(() => null);
  if (!body || typeof body.enabled !== "boolean") {
    return c.json(
      {
        success: false,
        error: {
          code: "INVALID_REQUEST",
          message: "enabled (boolean) is required",
        },
      },
      400,
    );
  }

  const existing = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!existing) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  if (userRole !== "admin" && existing.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  const now = new Date().toISOString();

  if (!body.enabled) {
    await db
      .update(projects)
      .set({
        shareEnabled: false,
        shareTokenHash: null,
        shareTokenCreatedAt: null,
        updatedAt: now,
      })
      .where(eq(projects.id, id))
      .returning()
      .get();

    return c.json({
      success: true,
      data: { enabled: false, hasShareToken: false },
    });
  }

  const shareToken = generateShareToken();
  const shareTokenHash = await hashShareToken(shareToken);

  await db
    .update(projects)
    .set({
      shareEnabled: true,
      shareTokenHash,
      shareTokenCreatedAt: now,
      updatedAt: now,
    })
    .where(eq(projects.id, id))
    .returning()
    .get();

  return c.json({
    success: true,
    data: {
      enabled: true,
      hasShareToken: true,
      shareToken,
      sharePath: `/share/${shareToken}`,
      shareTokenCreatedAt: now,
    },
  });
});

// Rotate the share token: the previous link is invalidated immediately.
projectsRoutes.post("/:id/share/rotate", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const db = c.var.db;

  const existing = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!existing) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  if (userRole !== "admin" && existing.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  if (!existing.shareEnabled) {
    return c.json(
      {
        success: false,
        error: {
          code: "SHARE_NOT_ENABLED",
          message: "Enable project sharing before rotating the link",
        },
      },
      400,
    );
  }

  const now = new Date().toISOString();
  const shareToken = generateShareToken();
  const shareTokenHash = await hashShareToken(shareToken);

  await db
    .update(projects)
    .set({
      shareEnabled: true,
      shareTokenHash,
      shareTokenCreatedAt: now,
      updatedAt: now,
    })
    .where(eq(projects.id, id))
    .returning()
    .get();

  return c.json({
    success: true,
    data: {
      enabled: true,
      hasShareToken: true,
      shareToken,
      sharePath: `/share/${shareToken}`,
      shareTokenCreatedAt: now,
    },
  });
});

// Create project
projectsRoutes.post("/", async c => {
  const body = await c.req.json<{
    name: string;
    description?: string;
    templateId?: string;
    config: Record<string, unknown>;
  }>();
  const db = c.var.db;

  const id = crypto.randomUUID();
  const baseSlug = body.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  // Add a small random suffix to ensure uniqueness
  const suffix = Math.random().toString(36).substring(2, 7);
  const slug = `${baseSlug}-${suffix}`;

  const userId = c.var.userId;
  if (!userId) {
    return c.json(
      {
        success: false,
        error: { code: "AUTH_REQUIRED", message: "Authentication required" },
      },
      401,
    );
  }

  try {
    const newProject = await db
      .insert(projects)
      .values({
        id,
        userId,
        name: body.name,
        slug,
        description: body.description,
        status: "draft",
        framework: "expo", // Default
        templateId: body.templateId || null,
        config: body.config || {},
      })
      .returning()
      .get();

    return c.json(
      {
        success: true,
        data: stripShareSecrets(newProject),
      },
      201,
    );
  } catch (err) {
    console.error("Database error creating project:", err);
    const message =
      err instanceof Error ? err.message : "Failed to create project";

    if (message.includes("UNIQUE constraint failed")) {
      return c.json(
        {
          success: false,
          error: {
            code: "CONFLICT",
            message: "A project with this name or slug already exists",
          },
        },
        409,
      );
    }

    return c.json(
      {
        success: false,
        error: {
          code: "DB_ERROR",
          message: `Database error: ${message}`,
        },
      },
      500,
    );
  }
});

// Update project
projectsRoutes.patch("/:id", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const body = await c.req.json<{
    name?: string;
    description?: string;
    status?: (typeof PROJECT_STATUS)[number];
    templateId?: string | null;
    config?: Record<string, unknown>;
  }>();
  const db = c.var.db;

  // Verify existence
  const existing = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!existing) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  // Check ownership
  if (userRole !== "admin" && existing.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  const updatedProject = await db
    .update(projects)
    .set({
      name: body.name,
      description: body.description,
      status: body.status,
      templateId: body.templateId ?? undefined,
      config: body.config,
      updatedAt: new Date().toISOString(),
    })
    .where(eq(projects.id, id))
    .returning()
    .get();

  return c.json({
    success: true,
    data: stripShareSecrets(updatedProject),
  });
});

// Delete project
projectsRoutes.delete("/:id", async c => {
  const id = c.req.param("id");
  const userId = c.var.userId;
  const userRole = c.var.userRole;
  const db = c.var.db;

  // Verify existence
  const existing = await db.query.projects.findFirst({
    where: eq(projects.id, id),
  });

  if (!existing) {
    return c.json(
      {
        success: false,
        error: { code: "NOT_FOUND", message: "Project not found" },
      },
      404,
    );
  }

  // Check ownership
  if (userRole !== "admin" && existing.userId !== userId) {
    return c.json(
      {
        success: false,
        error: { code: "FORBIDDEN", message: "Forbidden" },
      },
      403,
    );
  }

  await db.delete(projects).where(eq(projects.id, id)).run();

  return c.json({ success: true, data: { id } });
});
