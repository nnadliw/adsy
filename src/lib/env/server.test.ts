import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";


describe("getServerEnvironment", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("throws on missing DATABASE_URL", async () => {
    delete process.env.DATABASE_URL;
    const { getServerEnvironment } = await import("./server");
    expect(() => getServerEnvironment()).toThrow();
  });

  it("throws on invalid DATABASE_URL", async () => {
    process.env.DATABASE_URL = "mysql://localhost/db";
    const { getServerEnvironment } = await import("./server");
    expect(() => getServerEnvironment()).toThrow();
  });

  it("throws on short BETTER_AUTH_SECRET", async () => {
    process.env.BETTER_AUTH_SECRET = "short";
    const { getServerEnvironment } = await import("./server");
    expect(() => getServerEnvironment()).toThrow();
  });

  it("throws on missing BETTER_AUTH_URL", async () => {
    delete process.env.BETTER_AUTH_URL;
    const { getServerEnvironment } = await import("./server");
    expect(() => getServerEnvironment()).toThrow();
  });
});
