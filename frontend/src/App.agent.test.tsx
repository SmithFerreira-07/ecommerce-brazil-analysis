import { act, render, screen, waitFor } from "@testing-library/react";
import { createAgent } from "@ui-sdk/react/agent";
import { beforeEach, expect, test, vi } from "vitest";
import fixtures from "./test/fixtures.json";

vi.mock("./platform/EChart", () => ({ EChart: () => null, echarts: { registerMap: () => {} } }));

const requested: string[] = [];

beforeEach(() => {
  requested.length = 0;
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("fetch", async (input: string) => {
    requested.push(input);
    const path = input.split("?")[0] as keyof typeof fixtures;
    const body = fixtures[path];
    return new Response(JSON.stringify(body), { status: body ? 200 : 404 });
  });
});

const agent = createAgent();

test("an agent can find every control and re-slice the analysis", async () => {
  const { App } = await import("./App");
  render(<App />);
  await screen.findByRole("heading", { name: "Two years of Olist sales" });
  await screen.findByText(/orders from 96,096 customers/);

  const components = agent
    .snapshot()
    .filter((entry) => !entry.offPage && entry.component !== "more" && entry.component !== "closed");
  for (const entry of components) {
    expect(entry.label, `${entry.component} ${entry.ref} has no name`).toBeTruthy();
  }
  const labels = components.map((entry) => entry.label);
  for (const label of ["Chapters", "State", "Category", "Status"]) {
    expect(labels, `${label} is missing from the snapshot`).toContain(label);
  }

  const result = await agent.act({
    steps: [
      { ref: "State", action: "setValue", args: ["Rio de Janeiro (RJ)"] },
      { ref: "Category", action: "setValue", args: ["Bed, bath & table"] },
      { ref: "Chapters", action: "setValue", args: ["Geography"] },
    ],
  });
  expect(result.ok, result.error?.message).toBe(true);

  await waitFor(() => expect(window.location.search).toBe("?chapter=geography&state=RJ&category=bed_bath_table"));
  expect(requested.some((url) => url.startsWith("/api/geography?") && url.includes("state=RJ"))).toBe(true);
  expect(screen.getByRole("tab", { name: /Geography/ }).getAttribute("aria-selected")).toBe("true");
  await screen.findByRole("heading", { name: "Shipping across Brazil" });
  expect(screen.getByRole("button", { name: "Clear all" })).toBeTruthy();
});

test("the chapter and filters in the address reopen where the reader left", async () => {
  window.history.replaceState(null, "", "/?chapter=payments&status=delivered");
  const { App } = await import("./App");
  render(<App />);
  await screen.findByRole("heading", { name: "Payments and repeat buyers" });
  expect(requested.some((url) => url.startsWith("/api/payments?") && url.includes("status=delivered"))).toBe(true);
  expect(screen.getByRole("tab", { name: /Payments/ }).getAttribute("aria-selected")).toBe("true");
});

test("a status row filters every chapter and pressing it again clears the filter", async () => {
  const { App } = await import("./App");
  render(<App />);
  const toggle = await screen.findByRole("button", { name: "Show only canceled orders" });
  expect(toggle.getAttribute("aria-pressed")).toBe("false");
  await act(async () => toggle.click());
  await waitFor(() => expect(window.location.search).toBe("?status=canceled"));
  const pressed = await screen.findByRole("button", { name: "Show only canceled orders" });
  expect(pressed.getAttribute("aria-pressed")).toBe("true");
  await act(async () => pressed.click());
  await waitFor(() => expect(window.location.search).toBe(""));
});
