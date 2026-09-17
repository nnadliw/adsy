import { Metadata } from "next";

export const metadata: Metadata = {
  title: "Master Data",
};

export default function MasterDataLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6 w-full">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight">Master Data</h1>
        <p className="text-muted-foreground text-sm">
          Kelola Ad Accounts, Landing Pages, dan Meta Campaigns.
        </p>
      </div>
      <div className="border rounded-md bg-card shadow-sm p-6">{children}</div>
    </div>
  );
}
