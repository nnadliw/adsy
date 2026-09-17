import "dotenv/config";
import { eq } from "drizzle-orm";
import { db } from "./client";
import { adAccounts, landingPages, metaCampaigns } from "./schema/master-data";
import { auditLogs } from "./schema/audit";
import { randomUUID } from "node:crypto";

async function main() {
  console.log("Seeding Master Data...");
  const actorUserId = "seed_actor"; // dummy for dev seed

  // 1. Ad Accounts
  const adAccountNames = ["Adspro 1451", "Adspro 1452", "Adsumo HKM 16"];
  const accountsMap = new Map();

  for (const name of adAccountNames) {
    let [record] = await db
      .select()
      .from(adAccounts)
      .where(eq(adAccounts.name, name));
    if (!record) {
      [record] = await db.insert(adAccounts).values({ name }).returning();
      await db.insert(auditLogs).values({
        id: randomUUID(),
        actorUserId,
        action: "ad_account.create",
        entityType: "ad_account",
        entityId: record.id,
      });
      console.log(`Created Ad Account: ${name}`);
    }
    accountsMap.set(name, record.id);
  }

  // 2. Landing Pages
  const lpNames = ["SAATNYA KITA PEDULI SUDAN"];
  const lpsMap = new Map();

  for (const name of lpNames) {
    let [record] = await db
      .select()
      .from(landingPages)
      .where(eq(landingPages.name, name));
    if (!record) {
      [record] = await db.insert(landingPages).values({ name }).returning();
      await db.insert(auditLogs).values({
        id: randomUUID(),
        actorUserId,
        action: "landing_page.create",
        entityType: "landing_page",
        entityId: record.id,
      });
      console.log(`Created Landing Page: ${name}`);
    }
    lpsMap.set(name, record.id);
  }

  // 3. Meta Campaigns
  const campaignData = [
    {
      name: "SUDAN - ANAK GENDONG NANGIS",
      adAccount: "Adspro 1451",
      lp: "SAATNYA KITA PEDULI SUDAN",
    },
    {
      name: "SUDAN - UST. KHALID",
      adAccount: "Adspro 1452",
      lp: "SAATNYA KITA PEDULI SUDAN",
    },
    {
      name: "SUDAN - tendang",
      adAccount: "Adsumo HKM 16",
      lp: "SAATNYA KITA PEDULI SUDAN",
    },
  ];

  for (const c of campaignData) {
    let [record] = await db
      .select()
      .from(metaCampaigns)
      .where(eq(metaCampaigns.name, c.name));
    if (!record) {
      [record] = await db
        .insert(metaCampaigns)
        .values({
          name: c.name,
          adAccountId: accountsMap.get(c.adAccount),
          landingPageId: lpsMap.get(c.lp),
        })
        .returning();
      await db.insert(auditLogs).values({
        id: randomUUID(),
        actorUserId,
        action: "meta_campaign.create",
        entityType: "meta_campaign",
        entityId: record.id,
      });
      console.log(`Created Meta Campaign: ${c.name}`);
    }
  }

  console.log("Seeding complete.");
  process.exit(0);
}

main().catch((err) => {
  console.error("Seeding failed", err);
  process.exit(1);
});
