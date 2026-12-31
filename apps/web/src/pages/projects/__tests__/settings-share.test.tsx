import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import ProjectSettingsPage from "../settings";

const apiMocks = vi.hoisted(() => ({
  getProjectShare: vi.fn(),
  setProjectShareEnabled: vi.fn(),
  rotateProjectShareToken: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: apiMocks,
}));

function renderSettings() {
  return render(
    <MemoryRouter initialEntries={["/projects/project-1/settings"]}>
      <Routes>
        <Route
          path="/projects/:id/settings"
          element={<ProjectSettingsPage />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe("project share settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getProjectShare.mockResolvedValue({
      enabled: false,
      hasShareToken: false,
      shareTokenCreatedAt: null,
    });
  });

  it("starts disabled and shows the one-time link after enabling", async () => {
    const user = userEvent.setup();
    apiMocks.setProjectShareEnabled.mockResolvedValue({
      enabled: true,
      hasShareToken: true,
      shareToken: "token-one-123",
      sharePath: "/share/token-one-123",
      shareTokenCreatedAt: "2026-01-01T00:00:00.000Z",
    });
    renderSettings();

    const toggle = await screen.findByRole("checkbox", {
      name: /enable public share link/i,
    });
    expect((toggle as HTMLInputElement).checked).toBe(false);
    expect(screen.getByText(/Sharing disabled/)).toBeDefined();

    await user.click(toggle);

    expect(apiMocks.setProjectShareEnabled).toHaveBeenCalledWith(
      "project-1",
      true,
    );
    expect(screen.getByText(/Sharing enabled/)).toBeDefined();
    expect(screen.getByText(/only shown once/i)).toBeDefined();
    expect(
      screen.getByText(`${window.location.origin}/share/token-one-123`, {
        exact: false,
      }),
    ).toBeDefined();
  });

  it("rotating replaces the displayed link and disabling clears it", async () => {
    const user = userEvent.setup();
    apiMocks.getProjectShare.mockResolvedValue({
      enabled: true,
      hasShareToken: true,
      shareTokenCreatedAt: "2026-01-01T00:00:00.000Z",
    });
    apiMocks.rotateProjectShareToken.mockResolvedValue({
      enabled: true,
      hasShareToken: true,
      shareToken: "token-two-456",
      sharePath: "/share/token-two-456",
      shareTokenCreatedAt: "2026-01-02T00:00:00.000Z",
    });
    apiMocks.setProjectShareEnabled.mockResolvedValue({
      enabled: false,
      hasShareToken: false,
    });
    renderSettings();

    await user.click(
      await screen.findByRole("button", { name: /rotate link/i }),
    );
    expect(apiMocks.rotateProjectShareToken).toHaveBeenCalledWith("project-1");
    expect(
      screen.getByText(`${window.location.origin}/share/token-two-456`, {
        exact: false,
      }),
    ).toBeDefined();

    await user.click(screen.getByRole("button", { name: /disable sharing/i }));
    expect(apiMocks.setProjectShareEnabled).toHaveBeenCalledWith(
      "project-1",
      false,
    );
    expect(screen.getByText(/Sharing disabled/)).toBeDefined();
    expect(screen.queryByText(/token-two-456/)).toBeNull();
  });
});
