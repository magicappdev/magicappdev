import { describe, expect, it, vi } from "vitest";

import {
  AGENT_TOOLS,
  APPROVAL_CONTENT_PREVIEW_LIMIT,
  createPendingApproval,
  generateApprovalId,
  getTool,
  getToolsPrompt,
  parseToolCalls,
  requiresApproval,
  resolveApprovalDecision,
  summarizeToolCall,
  type ToolCall,
} from "../tools.js";

describe("requiresApproval", () => {
  it("does not require approval for read-only tools", () => {
    expect(requiresApproval("readFile")).toBe(false);
    expect(requiresApproval("listFiles")).toBe(false);
    expect(requiresApproval("searchCode")).toBe(false);
  });

  it("requires approval for mutating tools", () => {
    expect(requiresApproval("writeFile")).toBe(true);
    expect(requiresApproval("deleteFile")).toBe(true);
    expect(requiresApproval("runCommand")).toBe(true);
    expect(requiresApproval("generateComponent")).toBe(true);
    expect(requiresApproval("generateMultiFileProject")).toBe(true);
    expect(requiresApproval("batchWriteFiles")).toBe(true);
    expect(requiresApproval("patchError")).toBe(true);
  });

  it("defaults to requiring approval for unknown tools", () => {
    expect(requiresApproval("doesNotExist")).toBe(true);
  });
});

describe("parseToolCalls", () => {
  it("parses a single flat tool call", () => {
    const calls = parseToolCalls(
      'Let me read it TOOL_CALL:readFile{"path":"src/app.ts"} done',
    );
    expect(calls).toHaveLength(1);
    expect(calls[0].tool).toBe("readFile");
    expect(calls[0].parameters).toEqual({ path: "src/app.ts" });
    expect(calls[0].status).toBe("pending");
    expect(typeof calls[0].id).toBe("string");
  });

  it("parses multiple tool calls in one response", () => {
    const calls = parseToolCalls(
      'TOOL_CALL:readFile{"path":"a.ts"} then TOOL_CALL:readFile{"path":"b.ts"}',
    );
    expect(calls).toHaveLength(2);
    expect(calls.map(c => c.parameters)).toEqual([
      { path: "a.ts" },
      { path: "b.ts" },
    ]);
  });

  it("returns an empty array when there are no tool calls", () => {
    expect(parseToolCalls("Just a normal chat response")).toEqual([]);
  });

  it("skips calls with invalid JSON and warns", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      const calls = parseToolCalls("TOOL_CALL:readFile{not-json}");
      expect(calls).toEqual([]);
      expect(warn).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
    }
  });

  it("does not support nested JSON objects in parameters", () => {
    // The regex stops at the first closing brace, so nested objects
    // (e.g. generateMultiFileProject variables) fail to parse as a whole.
    // Pinned as a known limitation, not desired behavior.
    const calls = parseToolCalls(
      'TOOL_CALL:generateMultiFileProject{"templateSlug":"x","variables":{"a":1}}',
    );
    expect(calls).toEqual([]);
  });
});

describe("getTool", () => {
  it("returns the definition for a known tool", () => {
    expect(getTool("writeFile")?.requiresApproval).toBe(true);
  });

  it("returns undefined for an unknown tool", () => {
    expect(getTool("nope")).toBeUndefined();
  });
});

describe("getToolsPrompt", () => {
  it("marks approval-gated tools", () => {
    const prompt = getToolsPrompt();
    expect(prompt).toContain("writeFile");
    expect(prompt).toContain("[REQUIRES APPROVAL]");
  });

  it("covers every registered tool", () => {
    const prompt = getToolsPrompt();
    for (const name of Object.keys(AGENT_TOOLS)) {
      expect(prompt).toContain(name);
    }
  });
});

describe("generateApprovalId", () => {
  it("generates unique approval-scoped ids", () => {
    const a = generateApprovalId();
    const b = generateApprovalId();
    expect(a.startsWith("approval_")).toBe(true);
    expect(a).not.toBe(b);
  });
});

describe("createPendingApproval", () => {
  const toolCall: ToolCall = {
    id: "call-1",
    tool: "writeFile",
    parameters: { path: "src/app.ts", content: "hi" },
    status: "pending",
    timestamp: Date.now(),
  };

  it("builds a pending approval from a known tool", () => {
    const approval = createPendingApproval("agent-1", "session-1", toolCall);
    expect(approval.status).toBe("pending");
    expect(approval.agentId).toBe("agent-1");
    expect(approval.sessionId).toBe("session-1");
    expect(approval.tool).toBe("writeFile");
    expect(approval.parameters).toEqual(toolCall.parameters);
    expect(approval.description).toContain("Write or create a file");
  });

  it("falls back to an unknown-tool description", () => {
    const approval = createPendingApproval("agent-1", "session-1", {
      ...toolCall,
      tool: "mystery",
    });
    expect(approval.description).toContain("Unknown tool: mystery");
  });

  it("embeds the structured summary fields for the approval card", () => {
    const approval = createPendingApproval("agent-1", "session-1", toolCall);
    expect(approval.summary).toBe("Write src/app.ts");
    expect(approval.affectedFiles).toEqual(["src/app.ts"]);
    expect(approval.contentPreview).toBe("hi");
    expect(approval.command).toBeUndefined();
  });
});

describe("summarizeToolCall", () => {
  it("names the affected file and previews content for writeFile", () => {
    const summary = summarizeToolCall("writeFile", {
      path: "src/App.tsx",
      content: "export const App = () => null;",
    });
    expect(summary.summary).toBe("Write src/App.tsx");
    expect(summary.affectedFiles).toEqual(["src/App.tsx"]);
    expect(summary.contentPreview).toContain("export const App");
  });

  it("collects every file of batchWriteFiles", () => {
    const summary = summarizeToolCall("batchWriteFiles", {
      files: [
        { path: "a.ts", content: "aaa" },
        { path: "b.ts", content: "bbb" },
      ],
    });
    expect(summary.affectedFiles).toEqual(["a.ts", "b.ts"]);
    expect(summary.summary).toContain("2 files");
    expect(summary.contentPreview).toContain("--- a.ts ---");
    expect(summary.contentPreview).toContain("bbb");
  });

  it("surfaces the command for runCommand", () => {
    const summary = summarizeToolCall("runCommand", {
      command: "pnpm install lodash",
      cwd: "apps/web",
    });
    expect(summary.command).toBe("pnpm install lodash");
    expect(summary.summary).toContain("pnpm install lodash");
    expect(summary.summary).toContain("apps/web");
    expect(summary.affectedFiles).toEqual([]);
  });

  it("marks the deleted file for deleteFile", () => {
    const summary = summarizeToolCall("deleteFile", { path: "old.ts" });
    expect(summary.summary).toBe("Delete old.ts");
    expect(summary.affectedFiles).toEqual(["old.ts"]);
  });

  it("names file and error text for patchError", () => {
    const summary = summarizeToolCall("patchError", {
      errorMessage: "ReferenceError: foo is not defined",
      filePath: "src/App.tsx",
      errorType: "runtime",
      stackTrace: "at App (src/App.tsx:12:5)",
    });
    expect(summary.summary).toBe("Fix error in src/App.tsx");
    expect(summary.affectedFiles).toEqual(["src/App.tsx"]);
    expect(summary.contentPreview).toContain("ReferenceError");
    expect(summary.contentPreview).toContain("src/App.tsx:12:5");
  });

  it("falls back to path/filePath parameters for unknown tools", () => {
    const summary = summarizeToolCall("mystery", { path: "x/y.ts" });
    expect(summary.summary).toContain("Unknown tool: mystery");
    expect(summary.affectedFiles).toEqual(["x/y.ts"]);
  });

  it("truncates oversized content previews", () => {
    const summary = summarizeToolCall("writeFile", {
      path: "big.ts",
      content: "x".repeat(APPROVAL_CONTENT_PREVIEW_LIMIT + 500),
    });
    expect(summary.contentPreview).toContain("(truncated)");
    expect(summary.contentPreview!.length).toBeLessThan(
      APPROVAL_CONTENT_PREVIEW_LIMIT + 50,
    );
  });
});

describe("resolveApprovalDecision", () => {
  const pending = () =>
    createPendingApproval("agent-1", "session-1", {
      id: "call-1",
      tool: "writeFile",
      parameters: { path: "src/app.ts", content: "hi" },
      status: "pending",
      timestamp: Date.now(),
    });

  it("allows execution only when a pending approval is approved", () => {
    const decision = resolveApprovalDecision(pending(), true, "user-1");
    expect(decision.shouldExecute).toBe(true);
    expect(decision.alreadyDecided).toBe(false);
    expect(decision.approval.status).toBe("approved");
    expect(decision.approval.approvedBy).toBe("user-1");
    expect(decision.approval.approvedAt).toBeTypeOf("number");
  });

  it("never executes a rejected approval", () => {
    const decision = resolveApprovalDecision(pending(), false);
    expect(decision.shouldExecute).toBe(false);
    expect(decision.approval.status).toBe("rejected");
  });

  it("never re-executes an already-decided approval", () => {
    const decided = resolveApprovalDecision(pending(), false).approval;
    const lateApprove = resolveApprovalDecision(decided, true);
    expect(lateApprove.alreadyDecided).toBe(true);
    expect(lateApprove.shouldExecute).toBe(false);
    expect(lateApprove.approval.status).toBe("rejected");

    const approvedOnce = resolveApprovalDecision(pending(), true).approval;
    const duplicate = resolveApprovalDecision(approvedOnce, true);
    expect(duplicate.shouldExecute).toBe(false);
    expect(duplicate.alreadyDecided).toBe(true);
  });
});
