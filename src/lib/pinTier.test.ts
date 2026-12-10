// Run: npm test  (Node's built-in runner, no extra deps)
import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-ignore -- explicit .ts extension is required by Node's type stripping
import { matchPinTier } from "./pinTier.ts";

const ADMIN = "1234";
const SUPER = "9876";

test("admin PIN is admin, not super-admin (deleteConsent must reject it)", () => {
  assert.equal(matchPinTier("1234", ADMIN, SUPER), "admin");
});

test("super-admin PIN", () => {
  assert.equal(matchPinTier("9876", ADMIN, SUPER), "super");
});

test("wrong, empty, wrong-length and prefix PINs are rejected", () => {
  for (const pin of ["0000", "", "123", "12345", "98761", "١٢٣٤"]) {
    assert.equal(matchPinTier(pin, ADMIN, SUPER), null, pin);
  }
});

test("unset or empty env PINs never match", () => {
  assert.equal(matchPinTier("9876", undefined, undefined), null);
  assert.equal(matchPinTier("", "", ""), null);
});
