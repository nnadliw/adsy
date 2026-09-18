"use client";

import Link from "next/link";
import { useState, useTransition } from "react";

import { Modal } from "@/components/ui/modal";
import type {
  AdAccountRecord,
  LandingPageRecord,
  MetaCampaignListItem,
} from "@/modules/master-data/domain";
import {
  createMetaCampaignAction,
  setMetaCampaignStatusAction,
  updateMetaCampaignAction,
} from "../(actions)";

export function MetaCampaignsClient({
  initialData,
  adAccounts,
  landingPages,
}: {
  initialData: readonly MetaCampaignListItem[];
  adAccounts: readonly AdAccountRecord[];
  landingPages: readonly LandingPageRecord[];
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [adAccountId, setAdAccountId] = useState("");
  const [landingPageId, setLandingPageId] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const activeAdAccounts = adAccounts.filter(
    (account) => account.status === "ACTIVE" || account.id === adAccountId,
  );
  const activeLandingPages = landingPages.filter(
    (page) => page.status === "ACTIVE" || page.id === landingPageId,
  );

  const handleOpenNew = () => {
    setEditingId(null);
    setName("");
    setAdAccountId("");
    setLandingPageId("");
    setError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (campaign: MetaCampaignListItem) => {
    setEditingId(campaign.id);
    setName(campaign.name);
    setAdAccountId(campaign.adAccountId);
    setLandingPageId(campaign.landingPageId);
    setError("");
    setIsModalOpen(true);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    startTransition(async () => {
      try {
        setError("");
        if (editingId) {
          const result = await updateMetaCampaignAction(editingId, {
            name,
            adAccountId,
            landingPageId,
          });
          if (!result.success) {
            setError(result.message);
            return;
          }
        } else {
          await createMetaCampaignAction({ name, adAccountId, landingPageId });
        }
        setIsModalOpen(false);
      } catch {
        setError("Meta Campaign tidak dapat disimpan. Silakan coba lagi.");
      }
    });
  };

  const handleToggleStatus = (campaign: MetaCampaignListItem) => {
    startTransition(async () => {
      try {
        await setMetaCampaignStatusAction(
          campaign.id,
          campaign.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
        );
      } catch {
        setError("Status Meta Campaign tidak dapat diubah.");
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Meta Campaigns</h2>
          <p className="text-sm text-slate-500">
            Ringkasan mapping tetap tersedia di sini. Kelola mapping melalui
            halaman khusus Attribution Mapping.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            className="rounded-md border border-blue-200 bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100"
            href="/master/attribution-mappings"
          >
            Kelola Attribution Mapping
          </Link>
          <button
            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            onClick={handleOpenNew}
          >
            Add Meta Campaign
          </button>
        </div>
      </div>

      {error ? (
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}

      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Ad Account</th>
              <th className="px-4 py-3 font-medium">Landing Page</th>
              <th className="px-4 py-3 text-center font-medium">Mappings</th>
              <th className="w-32 px-4 py-3 text-center font-medium">Status</th>
              <th className="w-56 px-4 py-3 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {initialData.map((campaign) => (
              <tr className="hover:bg-gray-50" key={campaign.id}>
                <td className="px-4 py-3 font-medium">{campaign.name}</td>
                <td className="px-4 py-3 text-gray-600">
                  {campaign.adAccountName}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {campaign.landingPageName}
                </td>
                <td className="px-4 py-3 text-center">
                  <Link
                    className="rounded-full bg-blue-100 px-2 py-1 text-xs text-blue-800 hover:bg-blue-200"
                    href={`/master/attribution-mappings?lp=${campaign.landingPageId}&search=${encodeURIComponent(campaign.name)}`}
                  >
                    {campaign.activeMappingCount} aktif
                  </Link>
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-medium ${
                      campaign.status === "ACTIVE"
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {campaign.status}
                  </span>
                </td>
                <td className="space-x-3 px-4 py-3 text-right">
                  <button
                    className="text-blue-600 hover:underline"
                    onClick={() => handleOpenEdit(campaign)}
                  >
                    Edit
                  </button>
                  <button
                    className={
                      campaign.status === "ACTIVE"
                        ? "text-red-600 hover:underline"
                        : "text-green-600 hover:underline"
                    }
                    disabled={isPending}
                    onClick={() => handleToggleStatus(campaign)}
                  >
                    {campaign.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
            {initialData.length === 0 ? (
              <tr>
                <td className="px-4 py-8 text-center text-gray-500" colSpan={6}>
                  No Meta Campaigns found.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isPending && setIsModalOpen(false)}
        title={editingId ? "Edit Meta Campaign" : "Add Meta Campaign"}
      >
        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block text-sm font-medium text-gray-700">
            Ad Account
            <select
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm"
              disabled={isPending}
              onChange={(event) => setAdAccountId(event.target.value)}
              required
              value={adAccountId}
            >
              <option value="">-- Select Ad Account --</option>
              {activeAdAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Landing Page
            <select
              className="mt-1 w-full rounded-md border bg-white px-3 py-2 text-sm"
              disabled={isPending}
              onChange={(event) => setLandingPageId(event.target.value)}
              required
              value={landingPageId}
            >
              <option value="">-- Select Landing Page --</option>
              {activeLandingPages.map((page) => (
                <option key={page.id} value={page.id}>
                  {page.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium text-gray-700">
            Campaign Name
            <input
              className="mt-1 w-full rounded-md border px-3 py-2 text-sm"
              disabled={isPending}
              onChange={(event) => setName(event.target.value)}
              required
              value={name}
            />
          </label>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex justify-end gap-2 pt-3">
            <button
              className="rounded-md border px-4 py-2 text-sm"
              onClick={() => setIsModalOpen(false)}
              type="button"
            >
              Batal
            </button>
            <button
              className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
              disabled={isPending}
              type="submit"
            >
              {isPending ? "Menyimpan..." : "Simpan Campaign"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
