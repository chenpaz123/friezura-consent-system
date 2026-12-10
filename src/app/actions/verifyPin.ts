"use server";

import { headers } from "next/headers";
import { supabaseServer } from "@/lib/supabase/server";
import { matchPinTier } from "@/lib/pinTier";

export interface VerifyPinResult {
  valid: boolean;
  isSuperAdmin: boolean;
  /** Too many attempts from this IP; the client should wait out the window. */
  locked?: boolean;
}

// Wrong + in-flight attempts allowed per IP within the window set in begin_pin_attempt (supabase/schema.sql).
const MAX_ATTEMPTS = 10;
const DENIED: VerifyPinResult = { valid: false, isSuperAdmin: false };

/**
 * The only place PIN values are ever compared. ADMIN_PIN and SUPER_ADMIN_PIN
 * are plain (non NEXT_PUBLIC_) environment variables, so they're read only
 * on the server and never bundled into client-side JavaScript — unlike a
 * hardcoded constant, they can't be read out of the deployed site by
 * inspecting DevTools/Network. The client only ever learns pass/fail plus
 * which tier matched, never the values themselves.
 *
 * Every caller (PinGate, adminData, deleteConsent) goes through here, so the
 * per-IP attempt limit below covers every way of guessing a PIN. Each check
 * is recorded before the comparison (atomically, in begin_pin_attempt) so a
 * burst of parallel guesses can't slip past the count; a correct PIN deletes
 * its own record, so normal staff use never adds up to a lockout.
 */
export async function verifyPin(pin: string): Promise<VerifyPinResult> {
  if (!pin) return DENIED;

  // Vercel overwrites x-forwarded-for, so a client can't spoof its way to a fresh IP.
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0].trim() || "unknown";
  const { data: attempt, error } = await supabaseServer
    .rpc("begin_pin_attempt", { p_ip: ip })
    .single<{ attempt_id: number; recent_count: number }>();
  // Fail closed: without the limiter we don't compare PINs at all.
  if (error || !attempt) return DENIED;
  if (attempt.recent_count > MAX_ATTEMPTS) return { ...DENIED, locked: true };

  const tier = matchPinTier(pin, process.env.ADMIN_PIN, process.env.SUPER_ADMIN_PIN);
  if (!tier) return DENIED;

  const { error: deleteError } = await supabaseServer
    .from("pin_attempts")
    .delete()
    .eq("id", attempt.attempt_id);
  if (deleteError) console.error("pin_attempts cleanup failed:", deleteError.message);
  return { valid: true, isSuperAdmin: tier === "super" };
}
