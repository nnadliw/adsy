"use client";

import { PixelSnapshotPreview } from "@/modules/snapshots/application/preview-service";
import {
  formatROAS,
  parseIklan,
} from "@/modules/snapshots/presentation/input-model";

export interface CampaignInputState {
  iklanStr: string;
  spendStr: string;
  metaConversionValueStr: string;
}

export interface CampaignInputTableProps {
  preview: PixelSnapshotPreview;
  inputState: Record<string, CampaignInputState>;
  onInputChange: (
    metaCampaignId: string,
    field: keyof CampaignInputState,
    value: string,
  ) => void;
  disabled: boolean;
}

export function CampaignInputTable({
  preview,
  inputState,
  onInputChange,
  disabled,
}: CampaignInputTableProps) {
  return (
    <div className="rounded-md border bg-white overflow-x-auto">
      <table className="w-full min-w-[800px] text-sm text-left">
        <thead className="bg-muted/50 text-muted-foreground">
          <tr>
            <th scope="col" className="p-3 font-medium">
              Meta Campaign
            </th>
            <th scope="col" className="p-3 font-medium">
              Ad Account
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              IKLAN
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              WEB
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              SLSH
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              Spend
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              Meta Conversion Value
            </th>
            <th scope="col" className="p-3 font-medium text-right">
              ROAS
            </th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {preview.rows.map((row) => {
            const state = inputState[row.metaCampaignId] || {
              iklanStr: "",
              spendStr: "",
              metaConversionValueStr: "",
            };

            const iklanNum = parseIklan(state.iklanStr);
            let slsh = "—";
            if (
              iklanNum !== null &&
              preview.websiteDataStatus === "AVAILABLE" &&
              row.websiteLeads !== null
            ) {
              slsh = (iklanNum - row.websiteLeads).toString();
            }

            const roas = formatROAS(
              state.metaConversionValueStr,
              state.spendStr,
            );

            const campaignIdentity = row.metaCampaignName || row.metaCampaignId;

            return (
              <tr key={row.metaCampaignId} className="hover:bg-muted/30">
                <td className="p-3">
                  <div className="font-medium text-foreground">
                    {row.metaCampaignName}
                  </div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {row.metaCampaignId}
                  </div>
                </td>
                <td className="p-3">
                  <div className="text-foreground">{row.adAccountName}</div>
                  <div className="text-xs text-muted-foreground font-mono">
                    {row.adAccountId}
                  </div>
                </td>
                <td className="p-3 text-right">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`IKLAN untuk ${campaignIdentity}`}
                    placeholder="0"
                    disabled={disabled}
                    className="w-24 px-2 py-1 border rounded text-right tabular-nums disabled:bg-muted disabled:text-muted-foreground"
                    value={state.iklanStr || ""}
                    onChange={(e) =>
                      onInputChange(
                        row.metaCampaignId,
                        "iklanStr",
                        e.target.value,
                      )
                    }
                  />
                </td>
                <td className="p-3 text-right tabular-nums">
                  {preview.websiteDataStatus === "AVAILABLE" &&
                  row.websiteLeads !== null
                    ? row.websiteLeads
                    : "—"}
                </td>
                <td className="p-3 text-right tabular-nums">{slsh}</td>
                <td className="p-3 text-right">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Spend untuk ${campaignIdentity}`}
                    placeholder="0"
                    disabled={disabled}
                    className="w-32 px-2 py-1 border rounded text-right tabular-nums disabled:bg-muted disabled:text-muted-foreground"
                    value={state.spendStr || ""}
                    onChange={(e) =>
                      onInputChange(
                        row.metaCampaignId,
                        "spendStr",
                        e.target.value,
                      )
                    }
                  />
                </td>
                <td className="p-3 text-right">
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label={`Meta Conversion Value untuk ${campaignIdentity}`}
                    placeholder="0"
                    disabled={disabled}
                    className="w-32 px-2 py-1 border rounded text-right tabular-nums disabled:bg-muted disabled:text-muted-foreground"
                    value={state.metaConversionValueStr || ""}
                    onChange={(e) =>
                      onInputChange(
                        row.metaCampaignId,
                        "metaConversionValueStr",
                        e.target.value,
                      )
                    }
                  />
                </td>
                <td className="p-3 text-right tabular-nums text-muted-foreground">
                  {roas}
                </td>
              </tr>
            );
          })}
          {preview.rows.length === 0 && (
            <tr>
              <td colSpan={8} className="p-6 text-center text-muted-foreground">
                Tidak ada Meta Campaign aktif.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
