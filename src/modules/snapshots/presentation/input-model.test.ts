import { describe, it, expect } from "vitest";
import { formatROAS, parseIklan } from "./input-model";
import { parseWholeRupiah, serializeMoney } from "@/lib/money";

describe("input-model", () => {
  it("P11: IKLAN blank invalid", () => {
    expect(parseIklan("")).toBe(null);
    expect(parseIklan("   ")).toBe(null);
  });

  it("P12: IKLAN zero valid", () => {
    expect(parseIklan("0")).toBe(0);
    expect(parseIklan(" 0 ")).toBe(0);
  });

  it("P13: IKLAN negative invalid", () => {
    expect(parseIklan("-1")).toBe(null);
    expect(parseIklan("-500")).toBe(null);
  });

  it("P14: IKLAN decimal invalid", () => {
    expect(parseIklan("5.5")).toBe(null);
    expect(parseIklan("0.1")).toBe(null);
  });

  it("P15: IKLAN > PG integer max invalid (and non-digits)", () => {
    expect(parseIklan("2147483647")).toBe(2147483647);
    expect(parseIklan("2147483648")).toBe(null); // > PG integer max (2^31 - 1)
    expect(parseIklan("abc")).toBe(null);
  });

  it("P16: Spend kept BigInt-safe (> JS safe integer)", () => {
    const hugeSpend = "9007199254740993"; // > Number.MAX_SAFE_INTEGER (9007199254740991)
    const parsed = parseWholeRupiah(hugeSpend);
    expect(parsed).toBe(9007199254740993n);
    expect(parsed.toString()).toBe(hugeSpend);
  });

  it("P17: Conversion Value kept BigInt-safe (> JS safe integer)", () => {
    const hugeCv = "9007199254740993"; // > Number.MAX_SAFE_INTEGER
    const parsed = parseWholeRupiah(hugeCv);
    expect(parsed).toBe(9007199254740993n);
    expect(parsed.toString()).toBe(hugeCv);
  });

  it("P18: money values never require Number conversion and serialize accurately", () => {
    const hugeMoney = "9007199254740993";
    const serialized = serializeMoney(parseWholeRupiah(hugeMoney));
    expect(serialized).toBe(hugeMoney);
  });

  it("P19: zero Spend → ROAS — (and incomplete → —)", () => {
    expect(formatROAS("10000", "0")).toBe("—");
    expect(formatROAS("10000", "")).toBe("—");
    expect(formatROAS("", "10000")).toBe("—");
  });

  it("P20: BigInt-safe ROAS expected output with exact ratios and precision", () => {
    // Exact integer ratio
    expect(formatROAS("50000", "10000")).toBe("5");

    // Fractional ratio with trimmed trailing zeroes
    expect(formatROAS("55000", "10000")).toBe("5,5");
    expect(formatROAS("55550", "10000")).toBe("5,555");
    expect(formatROAS("55555", "10000")).toBe("5,5555");

    // Truncates past 4 decimals
    expect(formatROAS("100000", "30000")).toBe("3,3333");

    // Operands > JS safe integer
    expect(formatROAS("90071992547409930", "9007199254740993")).toBe("10");
  });
});
