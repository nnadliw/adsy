import { describe, expect, it } from "vitest";

import { formatRupiah, parseWholeRupiah, serializeMoney } from "@/lib/money";

describe("money utilities", () => {
  it("parses whole Rupiah without using floating point", () => {
    expect(parseWholeRupiah("Rp4.755.623".replace("Rp", ""))).toBe(4_755_623n);
    expect(serializeMoney(4_755_623n)).toBe("4755623");
  });

  it("accepts zero", () => {
    expect(parseWholeRupiah("0")).toBe(0n);
  });

  it("rejects negative and fractional values", () => {
    expect(() => parseWholeRupiah("-1")).toThrow();
    expect(() => parseWholeRupiah("10,5")).toThrow();
  });

  it("formats null distinctly from zero", () => {
    expect(formatRupiah(null)).toBe("—");
    expect(formatRupiah(0n)).toBe("Rp0");
  });
});
