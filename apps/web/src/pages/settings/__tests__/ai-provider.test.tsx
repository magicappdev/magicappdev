import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AiProviderSettingsPage from "../ai-provider";

const apiMocks = vi.hoisted(() => ({
  getAiKeys: vi.fn(),
  saveAiKey: vi.fn(),
  deleteAiKey: vi.fn(),
  testAiKey: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: apiMocks,
}));

vi.mock("../../../contexts/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "user-1", name: "Test User", email: "test@example.com" },
  }),
}));

describe("AI provider (BYOK) settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiMocks.getAiKeys.mockResolvedValue({ keys: [] });
    apiMocks.saveAiKey.mockResolvedValue({ id: "key-1", provider: "gemini" });
  });

  it("offers OpenRouter and Gemini with registry defaults", async () => {
    const user = userEvent.setup();
    render(<AiProviderSettingsPage />);

    const select = await screen.findByRole("combobox");
    expect(screen.getByRole("option", { name: "OpenRouter" })).toBeDefined();
    expect(
      screen.getByRole("option", { name: "Gemini (Google AI)" }),
    ).toBeDefined();

    await user.selectOptions(select, "openrouter");
    expect(
      screen.getByDisplayValue("https://openrouter.ai/api/v1"),
    ).toBeDefined();
    expect(screen.getByDisplayValue("openai/gpt-4o-mini")).toBeDefined();

    await user.selectOptions(select, "gemini");
    expect(
      screen.getByDisplayValue(
        "https://generativelanguage.googleapis.com/v1beta/openai",
      ),
    ).toBeDefined();
    expect(screen.getByDisplayValue("gemini-2.5-flash")).toBeDefined();
  });

  it("saves a Gemini key through the API with the selected provider", async () => {
    const user = userEvent.setup();
    render(<AiProviderSettingsPage />);

    const select = await screen.findByRole("combobox");
    await user.selectOptions(select, "gemini");
    await user.type(
      screen.getByPlaceholderText("AIza..."),
      "AIzaSy-test-gemini-key-123456",
    );
    await user.click(
      screen.getByRole("button", { name: /save provider key/i }),
    );

    expect(apiMocks.saveAiKey).toHaveBeenCalledWith(
      expect.objectContaining({
        provider: "gemini",
        apiKey: "AIzaSy-test-gemini-key-123456",
        modelName: "gemini-2.5-flash",
      }),
    );
    expect(
      await screen.findByText(/AI provider key saved successfully/i),
    ).toBeDefined();
  });
});
