/**
 * Public read-only project sharing.
 *
 * Mounted without auth middleware (see app.ts). The token in the path is
 * the only credential: it is hashed and compared against the stored hash,
 * and every failure (unknown token, sharing disabled, project gone)
 * returns the same 404 so the endpoint cannot be used to probe whether a
 * project exists. Request logging redacts this path segment.
 */

import { desc, eq, projectFiles, projects } from "@magicappdev/database";
import { type Context, Hono } from "hono";

import type { AppContext } from "../types.js";
import {
  hashShareToken,
  shareTokenHashMatches,
  toPublicSharedProject,
} from "../utils/project-share.js";

export const publicShareRoutes = new Hono<AppContext>();

function shareNotFound(c: Context<AppContext>) {
  return c.json(
    {
      success: false,
      error: {
        code: "SHARE_NOT_FOUND",
        message: "Shared project not found",
      },
    },
    404,
  );
}

publicShareRoutes.get("/:token", async c => {
  const token = c.req.param("token")?.trim();
  if (!token) {
    return shareNotFound(c);
  }

  const db = c.var.db;
  const presentedHash = await hashShareToken(token);

  const project = await db.query.projects.findFirst({
    where: eq(projects.shareTokenHash, presentedHash),
  });

  if (
    !project ||
    !project.shareEnabled ||
    !shareTokenHashMatches(project.shareTokenHash, presentedHash)
  ) {
    return shareNotFound(c);
  }

  const files = await db.query.projectFiles.findMany({
    where: eq(projectFiles.projectId, project.id),
    orderBy: [desc(projectFiles.updatedAt)],
    limit: 200,
  });

  return c.json({
    success: true,
    data: toPublicSharedProject(project, files),
  });
});
