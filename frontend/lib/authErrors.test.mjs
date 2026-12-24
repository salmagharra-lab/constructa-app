import assert from "node:assert/strict";
import { test } from "node:test";
import { authError, readCode } from "./authErrors.ts";

test("Neon Auth codes become the right message", () => {
  assert.equal(authError("EMAIL_NOT_VERIFIED"), "verify");
  assert.equal(authError("USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL"), "exists");
  assert.equal(authError("INVALID_EMAIL_OR_PASSWORD"), "credentials");
  assert.equal(authError("PASSWORD_TOO_SHORT"), "shortPassword");
  for (const c of ["INVALID_OTP", "OTP_EXPIRED", "TOO_MANY_ATTEMPTS"]) assert.equal(authError(c), "code");
  assert.equal(authError("HTTP_429"), "tooMany");
  assert.equal(authError("HTTP_500"), "generic");
});

test("a code is exactly 6 digits, spaces allowed", () => {
  assert.equal(readCode(" 123 456 "), "123456");
  for (const bad of ["", null, "12345", "1234567", "12a456", "١٢٣٤٥٦"]) assert.equal(readCode(bad), null);
});
