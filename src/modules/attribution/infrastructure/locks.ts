import { createHash } from "node:crypto";

export function getAdvisoryLockId(landingPageId: string): [number, number] {
  const hash = createHash("sha256").update(landingPageId).digest();
  return [hash.readInt32LE(0), hash.readInt32LE(4)];
}
