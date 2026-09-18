import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  usePathname: () => "/master/attribution-mappings",
}));

vi.mock("@/components/auth/sign-out-button", () => ({
  SignOutButton: () => <button>Keluar</button>,
}));

import { Sidebar } from "./sidebar";

describe("Sidebar", () => {
  afterEach(cleanup);

  it("adds the standalone Attribution Mapping page to Master Data navigation", () => {
    render(<Sidebar />);

    expect(
      screen.getByRole("link", { name: "Attribution Mappings" }),
    ).toHaveAttribute("href", "/master/attribution-mappings");
  });
});
