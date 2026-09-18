"use client";

import { useState, useTransition } from "react";
import type {
  MetaCampaignListItem,
  AdAccountRecord,
  LandingPageRecord,
  AttributionMappingRecord,
} from "@/modules/master-data/domain";
import type { UtmField } from "@/modules/attribution/domain/signature";
import { Modal } from "@/components/ui/modal";
import {
  createMetaCampaignAction,
  updateMetaCampaignAction,
  setMetaCampaignStatusAction,
  listAttributionMappings,
  createAttributionMappingAction,
  updateAttributionMappingAction,
  deactivateAttributionMappingAction,
  reactivateAttributionMappingAction,
} from "../(actions)";
import {
  buildMappingSignaturePayload,
  toggleMappingField,
} from "./mapping-form";

const UTM_FIELDS: UtmField[] = [
  "utm_source",
  "utm_medium",
  "utm_content",
  "utm_campaign",
  "utm_term",
  "utm_id",
];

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

  // Attribution Mapping State
  const [mappings, setMappings] = useState<readonly AttributionMappingRecord[]>(
    [],
  );
  const [isMappingLoading, setIsMappingLoading] = useState(false);

  // Mapping Form
  const [mappingError, setMappingError] = useState("");
  const [mappingFeedback, setMappingFeedback] = useState("");
  const [mappingEditingId, setMappingEditingId] = useState<string | null>(null);
  const [selectedFields, setSelectedFields] = useState<UtmField[]>([]);
  const [utmValues, setUtmValues] = useState<Record<string, string>>({});
  const [caseInsensitive, setCaseInsensitive] = useState(false);

  const activeAdAccounts = adAccounts.filter(
    (a) => a.status === "ACTIVE" || a.id === adAccountId,
  );
  const activeLandingPages = landingPages.filter(
    (p) => p.status === "ACTIVE" || p.id === landingPageId,
  );

  const loadMappings = async (campaignId: string) => {
    setIsMappingLoading(true);
    try {
      const result = await listAttributionMappings(campaignId);
      setMappings(result);
    } catch (e) {
      console.error(e);
      setMappingError("Mapping tidak dapat dimuat. Silakan coba lagi.");
    } finally {
      setIsMappingLoading(false);
    }
  };

  const handleOpenNew = () => {
    setEditingId(null);
    setName("");
    setAdAccountId("");
    setLandingPageId("");
    setError("");
    setMappings([]);
    resetMappingForm();
    setIsModalOpen(true);
  };

  const handleOpenEdit = (campaign: MetaCampaignListItem) => {
    setEditingId(campaign.id);
    setName(campaign.name);
    setAdAccountId(campaign.adAccountId);
    setLandingPageId(campaign.landingPageId);
    setError("");
    resetMappingForm();
    setIsModalOpen(true);
    loadMappings(campaign.id);
  };

  const resetMappingForm = () => {
    setMappingEditingId(null);
    setSelectedFields([]);
    setUtmValues({});
    setCaseInsensitive(false);
    setMappingError("");
    setMappingFeedback("");
  };

  const handleEditMapping = (mapping: AttributionMappingRecord) => {
    setMappingEditingId(mapping.id);
    setSelectedFields([...mapping.signature.fields]);
    setUtmValues({ ...mapping.signature.values });
    setCaseInsensitive(mapping.signature.utmCampaignCaseInsensitive);
    setMappingError("");
    setMappingFeedback("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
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
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to save Meta Campaign",
        );
      }
    });
  };

  const handleToggleStatus = (campaign: MetaCampaignListItem) => {
    startTransition(async () => {
      try {
        const newStatus = campaign.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
        await setMetaCampaignStatusAction(campaign.id, newStatus);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : "Failed to change status");
      }
    });
  };

  const handleSaveMapping = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;

    startTransition(async () => {
      try {
        setMappingError("");
        setMappingFeedback("");
        const signature = buildMappingSignaturePayload(
          selectedFields,
          utmValues,
          caseInsensitive,
        );

        const result = mappingEditingId
          ? await updateAttributionMappingAction(mappingEditingId, signature)
          : await createAttributionMappingAction({
              metaCampaignId: editingId,
              signature,
            });

        if (!result.success) {
          setMappingError(result.message);
          return;
        }

        await loadMappings(editingId);
        resetMappingForm();
        setMappingFeedback(result.message);
      } catch (err: unknown) {
        setMappingError(
          err instanceof Error ? err.message : "Failed to save mapping",
        );
      }
    });
  };

  const handleToggleMappingStatus = (mapping: AttributionMappingRecord) => {
    startTransition(async () => {
      try {
        if (!editingId) return;
        setMappingError("");
        setMappingFeedback("");
        const result =
          mapping.status === "ACTIVE"
            ? await deactivateAttributionMappingAction(mapping.id)
            : await reactivateAttributionMappingAction(mapping.id);
        if (!result.success) {
          setMappingError(result.message);
          return;
        }
        await loadMappings(editingId);
        setMappingFeedback(result.message);
      } catch (err: unknown) {
        setMappingError(
          err instanceof Error
            ? err.message
            : "Status mapping tidak dapat diubah.",
        );
      }
    });
  };

  const toggleField = (field: UtmField) => {
    const next = toggleMappingField(selectedFields, field, caseInsensitive);
    setSelectedFields(next.fields);
    setCaseInsensitive(next.utmCampaignCaseInsensitive);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Meta Campaigns</h2>
        <button
          onClick={handleOpenNew}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          Add Meta Campaign
        </button>
      </div>

      <div className="overflow-x-auto border rounded-md">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Ad Account</th>
              <th className="px-4 py-3 font-medium">Landing Page</th>
              <th className="px-4 py-3 font-medium text-center">Mappings</th>
              <th className="px-4 py-3 font-medium w-32 text-center">Status</th>
              <th className="px-4 py-3 font-medium w-48 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {initialData.map((campaign) => (
              <tr key={campaign.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-medium">{campaign.name}</td>
                <td className="px-4 py-3 text-gray-600">
                  {campaign.adAccountName}
                </td>
                <td className="px-4 py-3 text-gray-600">
                  {campaign.landingPageName}
                </td>
                <td className="px-4 py-3 text-center">
                  <span className="bg-blue-100 text-blue-800 text-xs px-2 py-1 rounded-full">
                    {campaign.activeMappingCount} active
                  </span>
                </td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex px-2 py-1 text-xs rounded-full font-medium ${
                      campaign.status === "ACTIVE"
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {campaign.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => handleOpenEdit(campaign)}
                    className="text-blue-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggleStatus(campaign)}
                    className={`hover:underline ${
                      campaign.status === "ACTIVE"
                        ? "text-red-600"
                        : "text-green-600"
                    }`}
                  >
                    {campaign.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
            {initialData.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                  No Meta Campaigns found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isPending && setIsModalOpen(false)}
        title={editingId ? "Edit Meta Campaign" : "Add Meta Campaign"}
      >
        <div className="space-y-6 max-h-[70vh] overflow-y-auto px-1">
          <form
            onSubmit={handleSubmit}
            className="space-y-4"
            id="campaign-form"
          >
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Ad Account
              </label>
              <select
                value={adAccountId}
                onChange={(e) => setAdAccountId(e.target.value)}
                disabled={isPending}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                required
              >
                <option value="">-- Select Ad Account --</option>
                {activeAdAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Landing Page
              </label>
              <select
                value={landingPageId}
                onChange={(e) => setLandingPageId(e.target.value)}
                disabled={isPending}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                required
              >
                <option value="">-- Select Landing Page --</option>
                {activeLandingPages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Campaign Name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isPending}
                className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. SUDAN - tendang"
                required
              />
            </div>
            {error && <p className="text-red-600 text-sm">{error}</p>}
          </form>

          {editingId && (
            <div className="border-t pt-6 space-y-4">
              <h3 className="font-semibold text-gray-900">
                Attribution Mappings
              </h3>

              {isMappingLoading ? (
                <p className="text-sm text-gray-500">Loading mappings...</p>
              ) : (
                <div className="space-y-3">
                  {mappings.map((m) => (
                    <div
                      key={m.id}
                      className={`p-3 border rounded-md flex flex-col gap-2 ${m.status === "INACTIVE" ? "bg-gray-50 opacity-75" : "bg-white"}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center">
                          <span
                            className={`text-xs px-2 py-0.5 rounded-full font-medium ${m.status === "ACTIVE" ? "bg-green-100 text-green-800" : "bg-gray-200 text-gray-600"}`}
                          >
                            {m.status}
                          </span>
                        </div>
                        <div className="space-x-2 text-sm">
                          <button
                            onClick={() => handleEditMapping(m)}
                            className="text-blue-600 hover:underline"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleMappingStatus(m)}
                            className="text-gray-600 hover:underline"
                          >
                            {m.status === "ACTIVE" ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {m.signature.fields.map((f) => (
                          <span
                            key={f}
                            className="text-xs bg-gray-100 border px-1.5 py-0.5 rounded text-gray-700"
                          >
                            <span className="font-semibold">{f}:</span>{" "}
                            {m.signature.values[f] || "—"}
                          </span>
                        ))}
                        {m.signature.utmCampaignCaseInsensitive && (
                          <span className="text-xs bg-yellow-50 text-yellow-800 border-yellow-200 border px-1.5 py-0.5 rounded">
                            Case-insensitive
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {mappings.length === 0 && (
                    <p className="text-sm text-gray-500 italic">
                      No mappings configured.
                    </p>
                  )}
                </div>
              )}

              <div className="bg-blue-50 border border-blue-100 p-4 rounded-md space-y-3">
                <h4 className="text-sm font-semibold text-blue-900">
                  {mappingEditingId ? "Edit Mapping" : "Add New Mapping"}
                </h4>
                <form onSubmit={handleSaveMapping} className="space-y-3">
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-blue-900 block">
                      Select Signature Fields (Exact Match)
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {UTM_FIELDS.map((f) => (
                        <label
                          key={f}
                          className="flex items-center space-x-1 bg-white px-2 py-1 border rounded text-xs cursor-pointer hover:bg-blue-50"
                        >
                          <input
                            type="checkbox"
                            checked={selectedFields.includes(f)}
                            onChange={() => toggleField(f)}
                            disabled={isPending}
                          />
                          <span>{f}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  {selectedFields.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-blue-200">
                      <label className="text-xs font-medium text-blue-900 block">
                        Exact UTM Values
                      </label>
                      <div className="grid grid-cols-1 gap-2">
                        {selectedFields.map((f) => (
                          <div key={f} className="flex flex-col">
                            <span className="text-xs text-gray-600 mb-1">
                              {f}
                            </span>
                            <input
                              type="text"
                              value={utmValues[f] || ""}
                              onChange={(e) =>
                                setUtmValues((prev) => ({
                                  ...prev,
                                  [f]: e.target.value,
                                }))
                              }
                              className="border rounded px-2 py-1 text-sm w-full"
                              required
                              disabled={isPending}
                            />
                          </div>
                        ))}
                      </div>

                      {selectedFields.includes("utm_campaign") && (
                        <label className="flex items-center space-x-2 mt-2 cursor-pointer text-sm">
                          <input
                            type="checkbox"
                            checked={caseInsensitive}
                            onChange={(e) =>
                              setCaseInsensitive(e.target.checked)
                            }
                            disabled={isPending}
                          />
                          <span className="text-gray-700">
                            Case-insensitive utm_campaign
                          </span>
                        </label>
                      )}
                    </div>
                  )}

                  {mappingError && (
                    <p className="text-red-600 text-sm bg-red-50 p-2 rounded">
                      {mappingError}
                    </p>
                  )}
                  {mappingFeedback && (
                    <p className="text-green-700 text-sm bg-green-50 p-2 rounded">
                      {mappingFeedback}
                    </p>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    {mappingEditingId && (
                      <button
                        type="button"
                        onClick={resetMappingForm}
                        className="text-xs px-3 py-1.5 text-gray-600 hover:bg-blue-100 rounded"
                        disabled={isPending}
                      >
                        Cancel Edit
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={selectedFields.length === 0 || isPending}
                      className="text-xs px-3 py-1.5 bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
                    >
                      {mappingEditingId ? "Update Mapping" : "Save Mapping"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end space-x-2 pt-4 border-t mt-4 p-4 bg-gray-50 rounded-b-lg">
          <button
            type="button"
            onClick={() => setIsModalOpen(false)}
            disabled={isPending}
            className="px-4 py-2 border rounded-md text-sm hover:bg-gray-100 bg-white"
          >
            Close
          </button>
          <button
            type="submit"
            form="campaign-form"
            disabled={isPending}
            className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
          >
            {isPending ? "Saving..." : "Save Campaign"}
          </button>
        </div>
      </Modal>
    </div>
  );
}
