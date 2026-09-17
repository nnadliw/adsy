const idrFormatter = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  currencyDisplay: "symbol",
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
});

export type Money = bigint;

export class InvalidMoneyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidMoneyError";
  }
}

export function parseWholeRupiah(value: string): Money {
  const normalized = value.trim().replaceAll(".", "");

  if (!/^\d+$/.test(normalized)) {
    throw new InvalidMoneyError(
      "Nilai Rupiah harus berupa bilangan bulat non-negatif.",
    );
  }

  return BigInt(normalized);
}

export function formatRupiah(value: Money | null): string {
  if (value === null) {
    return "—";
  }

  return idrFormatter.format(value).replace(/\s/g, "");
}

export function serializeMoney(value: Money): string {
  return value.toString();
}
