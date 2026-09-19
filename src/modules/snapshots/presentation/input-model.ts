import { parseWholeRupiah } from "@/lib/money";

export function formatROAS(
  metaConversionValueStr: string,
  spendStr: string,
): string {
  if (!metaConversionValueStr || !spendStr) return "—";

  let cv: bigint;
  let sp: bigint;

  try {
    cv = parseWholeRupiah(metaConversionValueStr);
    sp = parseWholeRupiah(spendStr);
  } catch {
    return "—";
  }

  if (sp === 0n) return "—";

  // Fixed point arithmetic to get max 4 decimal places without precision loss
  const multiplier = 10000n;
  const scaled = (cv * multiplier) / sp;

  // Format scaled value as decimal
  const str = scaled.toString().padStart(5, "0");
  const whole = str.slice(0, -4);
  const frac = str.slice(-4);

  const trimmedFrac = frac.replace(/0+$/, "");

  if (trimmedFrac === "") {
    return whole;
  }

  return `${whole},${trimmedFrac}`;
}

export function parseIklan(value: string): number | null {
  const normalized = value.trim();
  if (normalized === "") return null;
  if (!/^\d+$/.test(normalized)) return null;

  const num = Number(normalized);
  if (!Number.isSafeInteger(num) || num > 2147483647) return null;

  return num;
}
