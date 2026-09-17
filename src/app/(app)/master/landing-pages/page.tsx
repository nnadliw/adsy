import { listLandingPages } from "../(actions)";
import { LandingPagesClient } from "./client";

export default async function LandingPagesPage() {
  const pages = await listLandingPages();
  return <LandingPagesClient initialData={pages} />;
}
