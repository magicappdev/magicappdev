import type { WorkersAiRoute } from "@magicappdev/shared/constants";

/** Heuristic router used by MagicAgent to pick a Workers AI route. */
export class ModelRouter {
  static route(content: string): WorkersAiRoute {
    const complexityScore = (
      content.match(/code|function|class|api|database|schema/gi) || []
    ).length;
    if (content.length > 500 || complexityScore > 3) return "complex";
    if (content.match(/write|generate|create/i) && complexityScore > 0)
      return "code";
    if (content.length < 50) return "fast";
    return "chat";
  }
}
