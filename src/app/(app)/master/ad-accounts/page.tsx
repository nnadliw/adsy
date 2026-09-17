import { listAdAccounts } from "../(actions)";
import { AdAccountsClient } from "./client";

export default async function AdAccountsPage() {
  const accounts = await listAdAccounts();
  return <AdAccountsClient initialData={accounts} />;
}
