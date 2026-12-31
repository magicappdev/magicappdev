import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import {
  type CompletedApproval,
  type PendingApproval,
  PendingApprovals,
} from "../PendingApprovals";

const writeApproval: PendingApproval = {
  id: "approval_1",
  tool: "writeFile",
  parameters: {
    path: "src/App.tsx",
    content: "export const App = () => null;",
  },
  description:
    'Write or create a file in the project with parameters: {"path":"src/App.tsx"}',
  timestamp: Date.now(),
  status: "pending",
  summary: "Write src/App.tsx",
  affectedFiles: ["src/App.tsx"],
  contentPreview: "export const App = () => null;",
};

function setup(overrides: Partial<PendingApproval> = {}) {
  const onApprove = vi.fn();
  const onReject = vi.fn();
  render(
    <PendingApprovals
      approvals={[{ ...writeApproval, ...overrides }]}
      respondingIds={new Set()}
      onApprove={onApprove}
      onReject={onReject}
    />,
  );
  return { onApprove, onReject };
}

describe("PendingApprovals pending card", () => {
  it("shows tool, affected file, and content preview clearly", () => {
    setup();
    expect(screen.getByText("writeFile")).toBeDefined();
    expect(screen.getByText("Write src/App.tsx")).toBeDefined();
    expect(screen.getByText("src/App.tsx")).toBeDefined();
    expect(screen.getByText(/export const App/)).toBeDefined();
    expect(screen.getByRole("button", { name: /approve/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /reject/i })).toBeDefined();
  });

  it("derives command and cwd from legacy payloads without structured fields", () => {
    setup({
      tool: "runCommand",
      parameters: { command: "pnpm install lodash", cwd: "apps/web" },
      description: "Execute a shell command",
      summary: undefined,
      affectedFiles: undefined,
      contentPreview: undefined,
      command: undefined,
    });
    expect(screen.getByText(/pnpm install lodash/)).toBeDefined();
    expect(screen.getByText(/apps\/web/)).toBeDefined();
  });

  it("reject calls only onReject — the tool is never approved implicitly", async () => {
    const user = userEvent.setup();
    const { onApprove, onReject } = setup();
    await user.click(screen.getByRole("button", { name: /reject/i }));
    expect(onReject).toHaveBeenCalledTimes(1);
    expect(onReject).toHaveBeenCalledWith("approval_1");
    expect(onApprove).not.toHaveBeenCalled();
  });

  it("approve calls only onApprove", async () => {
    const user = userEvent.setup();
    const { onApprove, onReject } = setup();
    await user.click(screen.getByRole("button", { name: /approve/i }));
    expect(onApprove).toHaveBeenCalledTimes(1);
    expect(onApprove).toHaveBeenCalledWith("approval_1");
    expect(onReject).not.toHaveBeenCalled();
  });
});

describe("PendingApprovals completed cards", () => {
  const rejected: CompletedApproval = {
    ...writeApproval,
    id: "approval_done",
    status: "rejected",
  };

  it("shows the final rejected status and offers no action buttons", () => {
    render(
      <PendingApprovals
        approvals={[]}
        completedApprovals={[rejected]}
        respondingIds={new Set()}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("Rejected")).toBeDefined();
    expect(screen.getByText(/was rejected and was not executed/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /reject/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /approve/i })).toBeNull();
  });

  it("shows approved status for inline decided approvals", () => {
    render(
      <PendingApprovals
        approvals={[{ ...rejected, status: "approved" }]}
        respondingIds={new Set()}
        onApprove={vi.fn()}
        onReject={vi.fn()}
      />,
    );
    expect(screen.getByText("Approved")).toBeDefined();
    expect(screen.getByText(/was approved and executed/)).toBeDefined();
    expect(screen.queryByRole("button", { name: /approve/i })).toBeNull();
  });
});
