import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { LivePreview } from "../LivePreview";

const files = [
  {
    id: "1",
    projectId: "p1",
    path: "src/App.tsx",
    content: "export const App = () => <div>Hello</div>;",
    language: "tsx",
    size: 42,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
  },
];

function dispatchPreviewError() {
  act(() => {
    window.dispatchEvent(
      new MessageEvent("message", {
        data: {
          type: "MAGICAPPDEV_PREVIEW_ERROR",
          errorMessage: "ReferenceError: foo is not defined",
          filePath: "src/App.tsx",
          errorType: "runtime",
          stackTrace: "ReferenceError at App (src/App.tsx:3:7)",
        },
      }),
    );
  });
}

describe("LivePreview viewport switch", () => {
  it("switches desktop/tablet/mobile without reloading the iframe", async () => {
    const user = userEvent.setup();
    const { container } = render(<LivePreview projectId="p1" files={files} />);
    const iframe = container.querySelector("iframe");
    expect(iframe).not.toBeNull();
    const srcdocBefore = iframe!.getAttribute("srcdoc");
    expect(srcdocBefore).toContain("Hello");

    await user.click(screen.getByRole("button", { name: /mobile viewport/i }));

    const afterMobile = container.querySelector("iframe");
    // Same DOM node and same srcDoc: the preview was not reloaded, only the
    // wrapper width changed.
    expect(afterMobile).toBe(iframe);
    expect(afterMobile!.getAttribute("srcdoc")).toBe(srcdocBefore);
    expect(container.querySelector("[data-device='mobile']")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /tablet viewport/i }));
    expect(container.querySelector("iframe")).toBe(iframe);
    expect(iframe!.getAttribute("srcdoc")).toBe(srcdocBefore);
    expect(container.querySelector("[data-device='tablet']")).not.toBeNull();

    await user.click(screen.getByRole("button", { name: /desktop viewport/i }));
    expect(container.querySelector("iframe")).toBe(iframe);
    expect(iframe!.getAttribute("srcdoc")).toBe(srcdocBefore);
  });

  it("keeps the iframe sandbox attribute unchanged", () => {
    const { container } = render(<LivePreview projectId="p1" files={files} />);
    expect(container.querySelector("iframe")!.getAttribute("sandbox")).toBe(
      "allow-scripts allow-same-origin allow-forms allow-popups",
    );
  });
});

describe("LivePreview error surfacing", () => {
  it("shows build/runtime errors visibly without forwarding them automatically", () => {
    const onIframeError = vi.fn();
    window.addEventListener("MAGICAPPDEV_IFRAME_ERROR", onIframeError);
    try {
      render(<LivePreview projectId="p1" files={files} />);
      dispatchPreviewError();

      expect(screen.getByRole("alert")).toBeDefined();
      expect(
        screen.getByText("ReferenceError: foo is not defined"),
      ).toBeDefined();
      expect(screen.getByText(/src\/App\.tsx/)).toBeDefined();
      // Nothing reaches the agent until the user clicks.
      expect(onIframeError).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener("MAGICAPPDEV_IFRAME_ERROR", onIframeError);
    }
  });

  it("forwards an error only on click, exactly once", async () => {
    const user = userEvent.setup();
    const details: unknown[] = [];
    const listener = (event: Event) => {
      details.push((event as CustomEvent).detail);
    };
    window.addEventListener("MAGICAPPDEV_IFRAME_ERROR", listener);
    try {
      render(<LivePreview projectId="p1" files={files} />);
      dispatchPreviewError();

      const button = screen.getByRole("button", {
        name: /forward to agent fix/i,
      });
      await user.click(button);

      expect(details).toHaveLength(1);
      expect(details[0]).toEqual(
        expect.objectContaining({
          errorMessage: "ReferenceError: foo is not defined",
          filePath: "src/App.tsx",
          errorType: "runtime",
        }),
      );
      expect(
        screen.getByRole("button", { name: /sent to agent/i }),
      ).toBeDefined();
      // Button is disabled after forwarding: no duplicate agent requests.
      await user.click(screen.getByRole("button", { name: /sent to agent/i }));
      expect(details).toHaveLength(1);
    } finally {
      window.removeEventListener("MAGICAPPDEV_IFRAME_ERROR", listener);
    }
  });

  it("prefers the onRequestPatch callback when the parent provides one", async () => {
    const user = userEvent.setup();
    const onRequestPatch = vi.fn();
    render(
      <LivePreview
        projectId="p1"
        files={files}
        onRequestPatch={onRequestPatch}
      />,
    );
    dispatchPreviewError();
    await user.click(
      screen.getByRole("button", { name: /forward to agent fix/i }),
    );
    expect(onRequestPatch).toHaveBeenCalledTimes(1);
    expect(onRequestPatch).toHaveBeenCalledWith(
      expect.objectContaining({
        errorMessage: "ReferenceError: foo is not defined",
        filePath: "src/App.tsx",
        errorType: "runtime",
      }),
    );
  });
});
