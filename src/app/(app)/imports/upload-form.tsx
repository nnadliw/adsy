"use client";

import { useActionState } from "react";
import { uploadWebsiteWorkbookAction } from "./(actions)/upload";
import {
  REQUIRED_HEADERS,
  UTM_HEADERS,
} from "@/modules/imports/domain/workbook-parser";

interface LandingPage {
  id: string;
  name: string;
}

export function UploadForm({ landingPages }: { landingPages: LandingPage[] }) {
  const [state, action, isPending] = useActionState(
    uploadWebsiteWorkbookAction,
    null,
  );

  return (
    <form
      action={action}
      className="space-y-6 bg-white p-6 rounded-lg shadow-sm border"
    >
      {state?.error && (
        <div className="bg-red-50 text-red-600 p-4 rounded-md text-sm font-medium">
          {state.error}
        </div>
      )}

      <div className="bg-slate-50 border border-slate-200 rounded-md p-4 text-sm text-slate-700">
        <h3 className="font-semibold mb-2">Panduan Format File (.xlsx)</h3>
        <p className="mb-2">
          Pastikan file berisi kolom header berikut (harus sama persis):
        </p>
        <ul className="list-disc list-inside space-y-1 text-slate-600">
          {REQUIRED_HEADERS.map((h) => (
            <li key={h}>
              <strong>{h}</strong>
            </li>
          ))}
          <li>{UTM_HEADERS.join(", ")} (Opsional)</li>
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          File juga harus memiliki informasi{" "}
          <strong>Data Download: [waktu]</strong> pada baris awal.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="landingPageId"
          className="block text-sm font-medium text-slate-700"
        >
          Landing Page
        </label>
        <select
          id="landingPageId"
          name="landingPageId"
          required
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          defaultValue=""
        >
          <option value="" disabled>
            Select a Landing Page...
          </option>
          {landingPages.map((lp) => (
            <option key={lp.id} value={lp.id}>
              {lp.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">
          Transactions will be mapped directly to this landing page. Do not rely
          on workbook contents to infer this.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="coverageBusinessDate"
          className="block text-sm font-medium text-slate-700"
        >
          Tanggal Data
        </label>
        <input
          id="coverageBusinessDate"
          name="coverageBusinessDate"
          type="date"
          required
          className="block w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
        />
        <p className="text-xs text-slate-500">
          Tanggal bisnis yang dicakup oleh file ini.
        </p>
      </div>

      <div className="space-y-2">
        <label
          htmlFor="file"
          className="block text-sm font-medium text-slate-700"
        >
          Workbook File (.xlsx)
        </label>
        <input
          id="file"
          name="file"
          type="file"
          accept=".xlsx, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          required
          className="block w-full text-sm text-slate-500
            file:mr-4 file:py-2 file:px-4
            file:rounded-md file:border-0
            file:text-sm file:font-semibold
            file:bg-blue-50 file:text-blue-700
            hover:file:bg-blue-100"
        />
        <p className="text-xs text-slate-500">Max file size: 5MB</p>
      </div>

      <div className="pt-4 border-t">
        <button
          type="submit"
          disabled={isPending}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-md disabled:opacity-50 transition-colors"
        >
          {isPending ? "Uploading and Validating..." : "Upload and Preview"}
        </button>
      </div>
    </form>
  );
}
