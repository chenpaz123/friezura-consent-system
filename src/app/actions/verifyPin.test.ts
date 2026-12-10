// Run: npm test  (Node's built-in runner, no extra deps)
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore -- explicit .ts extension is required by Node's type stripping
import { verifyPin } from "./verifyPin.ts";

process.env.ADMIN_PIN = "1234";
process.env.SUPER_ADMIN_PIN = "9876";

test("admin PIN is valid but not super-admin (deleteConsent must reject it)", async () => {
  assert.deepEqual(await verifyPin("1234"), { valid: true, isSuperAdmin: false });
});

test("super-admin PIN", async () => {
  assert.deepEqual(await verifyPin("9876"), { valid: true, isSuperAdmin: true });
});

test("wrong, empty, wrong-length and prefix PINs are rejected", async () => {
  for (const pin of ["0000", "", "123", "12345", "98761", "١٢٣٤"]) {
    assert.deepEqual(await verifyPin(pin), { valid: false, isSuperAdmin: false }, pin);
  }
});

test("unset env PINs never match", async () => {
  delete process.env.SUPER_ADMIN_PIN;
  delete process.env.ADMIN_PIN;
  assert.equal((await verifyPin("9876")).valid, false);
  assert.equal((await verifyPin("")).valid, false);
});
