"use client";

import { useState, useTransition } from "react";
import type { LandingPageRecord } from "@/modules/master-data/domain";
import { Modal } from "@/components/ui/modal";
import {
  createLandingPageAction,
  updateLandingPageAction,
  setLandingPageStatusAction,
} from "../(actions)";

export function LandingPagesClient({
  initialData,
}: {
  initialData: readonly LandingPageRecord[];
}) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleOpenNew = () => {
    setEditingId(null);
    setName("");
    setError("");
    setIsModalOpen(true);
  };

  const handleOpenEdit = (acc: LandingPageRecord) => {
    setEditingId(acc.id);
    setName(acc.name);
    setError("");
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      try {
        setError("");
        if (editingId) {
          await updateLandingPageAction(editingId, name);
        } else {
          await createLandingPageAction(name);
        }
        setIsModalOpen(false);
      } catch (err: unknown) {
        setError(
          err instanceof Error ? err.message : "Failed to save Landing Page",
        );
      }
    });
  };

  const handleToggleStatus = (acc: LandingPageRecord) => {
    startTransition(async () => {
      try {
        const newStatus = acc.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
        await setLandingPageStatusAction(acc.id, newStatus);
      } catch (err: unknown) {
        alert(err instanceof Error ? err.message : "Failed to change status");
      }
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold">Landing Pages</h2>
        <button
          onClick={handleOpenNew}
          className="bg-blue-600 text-white px-4 py-2 rounded-md hover:bg-blue-700 text-sm font-medium"
        >
          Add Landing Page
        </button>
      </div>

      <div className="overflow-x-auto border rounded-md">
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50 border-b">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium w-32 text-center">Status</th>
              <th className="px-4 py-3 font-medium w-48 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {initialData.map((acc) => (
              <tr key={acc.id} className="hover:bg-gray-50">
                <td className="px-4 py-3">{acc.name}</td>
                <td className="px-4 py-3 text-center">
                  <span
                    className={`inline-flex px-2 py-1 text-xs rounded-full font-medium ${
                      acc.status === "ACTIVE"
                        ? "bg-green-100 text-green-700"
                        : "bg-gray-100 text-gray-700"
                    }`}
                  >
                    {acc.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => handleOpenEdit(acc)}
                    className="text-blue-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleToggleStatus(acc)}
                    className={`hover:underline ${
                      acc.status === "ACTIVE"
                        ? "text-red-600"
                        : "text-green-600"
                    }`}
                  >
                    {acc.status === "ACTIVE" ? "Deactivate" : "Activate"}
                  </button>
                </td>
              </tr>
            ))}
            {initialData.length === 0 && (
              <tr>
                <td colSpan={3} className="px-4 py-8 text-center text-gray-500">
                  No Landing Pages found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={() => !isPending && setIsModalOpen(false)}
        title={editingId ? "Edit Landing Page" : "Add Landing Page"}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={isPending}
              className="w-full border rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              placeholder="e.g. SAATNYA KITA PEDULI SUDAN"
              required
            />
          </div>
          {error && <p className="text-red-600 text-sm">{error}</p>}
          <div className="flex justify-end space-x-2 pt-4">
            <button
              type="button"
              onClick={() => setIsModalOpen(false)}
              disabled={isPending}
              className="px-4 py-2 border rounded-md text-sm hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className="px-4 py-2 bg-blue-600 text-white rounded-md text-sm hover:bg-blue-700 disabled:opacity-50"
            >
              {isPending ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
