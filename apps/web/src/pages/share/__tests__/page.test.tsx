import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import SharedProjectPage from "../page";

const apiMocks = vi.hoisted(() => ({
  getPublicSharedProject: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: apiMocks,
}));

function renderSharePage(token = "token-one-123") {
  return render(
    <MemoryRouter initialEntries={[`/share/${token}`]}>
      <Routes>
        <Route path="/share/:token" element={<SharedProjectPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("public shared project page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the read-only snapshot without any editing controls", async () => {
    apiMocks.getPublicSharedProject.mockResolvedValue({
      project: {
        name: "Demo App",
        slug: "demo-app",
        description: "A demo project",
        status: "active",
        framework: "expo",
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      files: [
        {
          path: "src/index.ts",
          language: "typescript",
          size: 36,
          content: 'export const greeting = "hello";',
        },
      ],
      readOnly: true,
    });
    renderSharePage();

    expect(await screen.findByText("Demo App")).toBeDefined();
    expect(screen.getAllByText(/read-only/i).length).toBeGreaterThan(0);
    expect(screen.getByText("src/index.ts")).toBeDefined();
    expect(screen.getByText(/export const greeting/)).toBeDefined();
    expect(screen.queryByRole("button")).toBeNull();
    expect(apiMocks.getPublicSharedProject).toHaveBeenCalledWith(
      "token-one-123",
    );
  });

  it("shows a friendly error for dead links instead of project data", async () => {
    apiMocks.getPublicSharedProject.mockRejectedValue(
      new Error("Shared project not found"),
    );
    renderSharePage("dead-token");

    expect(await screen.findByText(/Link not available/i)).toBeDefined();
    expect(screen.queryByText("Demo App")).toBeNull();
  });
});
