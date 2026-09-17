import { describe, expect, it } from "vitest";

import { BUSINESS_TIME_ZONE, toBusinessDate } from "@/lib/datetime";

describe("business time utilities", () => {
  it("uses the approved Jakarta timezone", () => {
    expect(BUSINESS_TIME_ZONE).toBe("Asia/Jakarta");
  });

  it("derives the Jakarta calendar date across a UTC boundary", () => {
    expect(toBusinessDate(new Date("2026-09-16T17:30:00.000Z"))).toBe(
      "2026-09-17",
    );
  });
});
