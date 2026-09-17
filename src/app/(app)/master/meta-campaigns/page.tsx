import {
  listMetaCampaigns,
  listAdAccounts,
  listLandingPages,
} from "../(actions)";
import { MetaCampaignsClient } from "./client";

export default async function MetaCampaignsPage() {
  const [campaigns, adAccounts, landingPages] = await Promise.all([
    listMetaCampaigns(),
    listAdAccounts(),
    listLandingPages(),
  ]);

  return (
    <MetaCampaignsClient
      initialData={campaigns}
      adAccounts={adAccounts}
      landingPages={landingPages}
    />
  );
}
