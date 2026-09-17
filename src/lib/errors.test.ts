import { describe, expect, it } from "vitest";

import { ApplicationError, getSafeErrorMessage } from "@/lib/errors";

describe("safe errors", () => {
  it("exposes an actionable application error", () => {
    const error = new ApplicationError({
      code: "INVALID_FILE",
      message: "File tidak dapat dibaca.",
    });

    expect(getSafeErrorMessage(error)).toBe("File tidak dapat dibaca.");
  });

  it("does not expose an unexpected internal error", () => {
    expect(
      getSafeErrorMessage(new Error("database password leaked")),
    ).not.toContain("database password");
  });
});
