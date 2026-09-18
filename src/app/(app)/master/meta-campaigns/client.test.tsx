import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../(actions)", () => ({
  createMetaCampaignAction: vi.fn(),
  updateMetaCampaignAction: vi.fn(),
  setMetaCampaignStatusAction: vi.fn(),
}));

import { MetaCampaignsClient } from "./client";

describe("MetaCampaignsClient mapping summary", () => {
  afterEach(cleanup);

  it("routes mapping management to the standalone page without duplicate mutation controls", () => {
    render(
      <MetaCampaignsClient
        adAccounts={[]}
        landingPages={[]}
        initialData={[
          {
            id: "campaign-1",
            name: "Campaign One",
            adAccountId: "account-1",
            adAccountName: "Account One",
            landingPageId: "lp-1",
            landingPageName: "Landing One",
            activeMappingCount: 2,
            status: "ACTIVE",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            updatedAt: new Date("2026-01-01T00:00:00.000Z"),
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("link", { name: "Kelola Attribution Mapping" }),
    ).toHaveAttribute("href", "/master/attribution-mappings");
    expect(screen.getByRole("link", { name: "2 aktif" })).toHaveAttribute(
      "href",
      "/master/attribution-mappings?lp=lp-1&search=Campaign%20One",
    );
    expect(screen.queryByText("Add New Mapping")).not.toBeInTheDocument();
    expect(screen.queryByText("Update Mapping")).not.toBeInTheDocument();
  });
});
