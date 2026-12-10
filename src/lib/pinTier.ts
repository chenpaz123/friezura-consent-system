import crypto from "crypto";

/**
 * Server-only (uses node:crypto). Pure PIN comparison, split out of the
 * verifyPin Server Action so it can be unit-tested without Next/Supabase.
 */
export type PinTier = "super" | "admin" | null;

function secureCompare(a: string | undefined, b: string): boolean {
  if (!a) return false;
  const bufferA = Buffer.from(a, "utf-8");
  const bufferB = Buffer.from(b, "utf-8");

  if (bufferA.length !== bufferB.length) {
    // Perform dummy comparison to mitigate timing attacks based on length mismatch response time differences
    crypto.timingSafeEqual(bufferA, bufferA);
    return false;
  }

  return crypto.timingSafeEqual(bufferA, bufferB);
}

export function matchPinTier(
  pin: string,
  adminPin: string | undefined,
  superAdminPin: string | undefined
): PinTier {
  if (!pin) return null;
  if (secureCompare(superAdminPin, pin)) return "super";
  if (secureCompare(adminPin, pin)) return "admin";
  return null;
}
