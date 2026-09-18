import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  requireSession: vi.fn(),
  getPage: vi.fn(),
  listLandingPages: vi.fn(),
}));

vi.mock("@/modules/auth/session", () => ({
  requireSession: mocks.requireSession,
}));

vi.mock("@/modules/master-data/attribution-mapping-queries", () => ({
  ATTRIBUTION_MAPPING_PAGE_SIZE: 20,
  AttributionMappingQueries: class {
    getPage = mocks.getPage;
  },
}));

vi.mock("@/modules/master-data/repository", () => ({
  DrizzleMasterDataRepository: class {
    listLandingPages = mocks.listLandingPages;
  },
}));

vi.mock("./client", () => ({
  AttributionMappingsClient: (props: {
    userRole: string;
    data: Array<Record<string, unknown>>;
  }) => (
    <div>
      <span>role:{props.userRole}</span>
      <span>campaign:{String(props.data[0]?.metaCampaignName ?? "")}</span>
      <span>status:{String(props.data[0]?.status ?? "")}</span>
      <span>
        target-status:{String(props.data[0]?.metaCampaignStatus ?? "")}
      </span>
      <span>payload:{JSON.stringify(props.data)}</span>
    </div>
  ),
}));

import AttributionMappingsPage from "./page";

const row = {
  id: "mapping-1",
  landingPageId: "lp-1",
  landingPageName: "Landing One",
  landingPageStatus: "ACTIVE",
  metaCampaignId: "campaign-1",
  metaCampaignName: "Campaign One",
  metaCampaignStatus: "INACTIVE",
  adAccountName: "Account One",
  status: "INACTIVE",
  signature: {
    fields: ["utm_source"],
    values: { utm_source: "facebook" },
    utmCampaignCaseInsensitive: false,
  },
  updatedAt: new Date("2026-09-18T00:00:00.000Z"),
};

describe("AttributionMappingsPage", () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPage.mockResolvedValue({
      data: [row],
      total: 1,
      totalPages: 1,
      page: 1,
    });
    mocks.listLandingPages.mockResolvedValue([]);
  });

  it.each(["ADMIN", "OPERATOR"] as const)(
    "allows authenticated %s page access",
    async (role) => {
      mocks.requireSession.mockResolvedValueOnce({ user: { role } });
      render(
        await AttributionMappingsPage({ searchParams: Promise.resolve({}) }),
      );

      expect(screen.getByText(`role:${role}`)).toBeInTheDocument();
      expect(screen.getByText("campaign:Campaign One")).toBeInTheDocument();
      expect(screen.getByText("status:INACTIVE")).toBeInTheDocument();
      expect(screen.getByText("target-status:INACTIVE")).toBeInTheDocument();
      expect(screen.getByText(/facebook/)).toBeInTheDocument();
      expect(screen.getByText(/payload:/).textContent).not.toContain(
        "signatureHash",
      );
    },
  );

  it("denies unauthenticated page access before querying mapping data", async () => {
    mocks.requireSession.mockRejectedValueOnce(new Error("NEXT_REDIRECT"));

    await expect(
      AttributionMappingsPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect(mocks.getPage).not.toHaveBeenCalled();
  });

  it("passes validated server-side filters and pagination to the query", async () => {
    mocks.requireSession.mockResolvedValueOnce({ user: { role: "ADMIN" } });
    render(
      await AttributionMappingsPage({
        searchParams: Promise.resolve({
          page: "2",
          lp: "lp-2",
          status: "INACTIVE",
          search: " sale ",
        }),
      }),
    );

    expect(mocks.getPage).toHaveBeenCalledWith({
      page: 2,
      pageSize: 20,
      landingPageId: "lp-2",
      status: "INACTIVE",
      search: "sale",
    });
  });
});
