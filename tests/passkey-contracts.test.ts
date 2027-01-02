import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  authenticatorName,
  isPasskeyCeremonyAborted,
  normalizePasskeys,
  passkeyDisplayName,
  passkeyFailureCopy,
} from "../src/features/auth/passkey";
import { authFailureCopy } from "../src/features/auth/email-client";

/**
 * Pure passkey contracts: authenticator naming, display-name fallbacks,
 * ceremony-abort quietness, honest failure copy, and wire-shape normalization.
 */

describe("isPasskeyCeremonyAborted", () => {
  it("treats user dismissal as quiet, never an error", () => {
    for (const code of [
      "ERROR_CEREMONY_ABORTED",
      "ERROR_USER_CANCELLED",
      "AUTH_CANCELLED",
      "REGISTRATION_CANCELLED",
      "NotAllowedError",
    ]) {
      assert.equal(isPasskeyCeremonyAborted(code), true, `${code} must stay quiet`);
    }
  });

  it("does not hide real failures", () => {
    for (const code of [
      null,
      undefined,
      "",
      "AUTHENTICATION_FAILED",
      "FAILED_TO_VERIFY_REGISTRATION",
      "PREVIOUSLY_REGISTERED",
      "SESSION_REQUIRED",
      "TWO_FACTOR_REQUIRED",
      "UNKNOWN",
    ]) {
      assert.equal(isPasskeyCeremonyAborted(code), false, `${String(code)} must surface`);
    }
  });
});

describe("passkeyFailureCopy", () => {
  it("maps known codes to specific honest lines", () => {
    assert.match(passkeyFailureCopy("PREVIOUSLY_REGISTERED"), /already registered on this account/);
    assert.match(passkeyFailureCopy("FAILED_TO_VERIFY_REGISTRATION"), /couldn't be verified/);
    assert.match(passkeyFailureCopy("AUTHENTICATION_FAILED"), /couldn't be verified/);
    assert.match(passkeyFailureCopy("FAILED_TO_UPDATE_PASSKEY"), /couldn't be updated/);
    assert.match(passkeyFailureCopy("PASSKEY_NOT_FOUND"), /no longer registered/);
    assert.match(
      passkeyFailureCopy("YOU_ARE_NOT_ALLOWED_TO_REGISTER_THIS_PASSKEY"),
      /can't register that passkey/,
    );
    assert.match(passkeyFailureCopy("ORIGIN_NOT_CONFIGURED"), /aren't configured for this domain/);
    assert.match(passkeyFailureCopy("CHALLENGE_NOT_FOUND"), /request expired/);
    assert.match(passkeyFailureCopy("SESSION_REQUIRED"), /Sign in again/);
    // A two-factor account must be sent to password + authenticator, not retried.
    assert.equal(passkeyFailureCopy("TWO_FACTOR_REQUIRED"), authFailureCopy("two-factor-required"));
    assert.match(passkeyFailureCopy("TWO_FACTOR_REQUIRED"), /two-factor sign-in/i);
    assert.match(passkeyFailureCopy("TWO_FACTOR_REQUIRED"), /email and password/i);
    assert.match(passkeyFailureCopy("TWO_FACTOR_REQUIRED"), /authenticator code/i);
    assert.doesNotMatch(
      passkeyFailureCopy("TWO_FACTOR_REQUIRED"),
      /couldn't complete|retry shortly/i,
    );
  });

  it("falls back honestly for unknown or missing codes and never blames a third party", () => {
    for (const code of [null, undefined, "", "SOMETHING_NEW"]) {
      const copy = passkeyFailureCopy(code);
      assert.match(copy, /couldn't complete/);
      assert.doesNotMatch(copy, /Neon|console|hosted/i);
      assert.match(copy, /retry shortly/i);
    }
    for (const code of [
      "PREVIOUSLY_REGISTERED",
      "FAILED_TO_VERIFY_REGISTRATION",
      "PASSKEY_NOT_FOUND",
      "ORIGIN_NOT_CONFIGURED",
      "SESSION_REQUIRED",
    ]) {
      assert.doesNotMatch(passkeyFailureCopy(code), /\b\d{1,3}%\s+(uptime|less|faster|fewer)\b/i);
    }
  });
});

describe("authenticator naming", () => {
  it("recognizes known AAGUIDs regardless of case or whitespace", () => {
    assert.equal(
      authenticatorName("EA9B8D66-4D01-1D21-3CE4-B6B48CB575D4"),
      "Google Password Manager",
    );
    assert.equal(authenticatorName(" 08987058-cadc-4b81-b6e1-30de50dcbe96 "), "Windows Hello");
    assert.equal(authenticatorName("bada5566-a7aa-401f-bd96-45619a55120d"), "1Password");
  });

  it("returns null for the anonymous AAGUID and unknown values", () => {
    assert.equal(authenticatorName("00000000-0000-0000-0000-000000000000"), null);
    assert.equal(authenticatorName(""), null);
    assert.equal(authenticatorName(null), null);
    assert.equal(authenticatorName(undefined), null);
    assert.equal(authenticatorName("11111111-2222-3333-4444-555555555555"), null);
  });
});

describe("passkeyDisplayName", () => {
  it("prefers the reader's name, then a known authenticator, then the generic label", () => {
    assert.equal(
      passkeyDisplayName({
        name: "Laptop",
        aaguid: "08987058-cadc-4b81-b6e1-30de50dcbe96",
      }),
      "Laptop",
    );
    assert.equal(
      passkeyDisplayName({
        name: null,
        aaguid: "08987058-cadc-4b81-b6e1-30de50dcbe96",
      }),
      "Windows Hello",
    );
    assert.equal(
      passkeyDisplayName({
        name: null,
        aaguid: "00000000-0000-0000-0000-000000000000",
      }),
      "Passkey",
    );
    // Whitespace-only names are normalized to null at the wire boundary, so
    // the rendered label falls through to the authenticator/generic label.
    const [blank] = normalizePasskeys([{ id: "pk_blank", name: "   " }]);
    assert.equal(passkeyDisplayName(blank), "Passkey");
    assert.equal(passkeyDisplayName({ name: null, aaguid: null }), "Passkey");
  });
});

describe("normalizePasskeys", () => {
  it("drops malformed rows and normalizes optional fields", () => {
    const rows = normalizePasskeys([
      {
        id: "pk_1",
        name: "Phone",
        aaguid: "08987058-cadc-4b81-b6e1-30de50dcbe96",
        deviceType: "multiDevice",
        backedUp: true,
        createdAt: "2026-01-02T03:04:05.000Z",
      },
      {
        id: "pk_2",
        name: "",
        aaguid: null,
        backedUp: false,
        createdAt: new Date("2026-02-03T04:05:06.000Z"),
      },
      { id: "pk_3", name: "   ", backedUp: "yes" },
      { name: "missing id" },
      null,
      "not an object",
    ]);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows[0], {
      id: "pk_1",
      name: "Phone",
      aaguid: "08987058-cadc-4b81-b6e1-30de50dcbe96",
      deviceType: "multiDevice",
      backedUp: true,
      createdAt: "2026-01-02T03:04:05.000Z",
    });
    assert.deepEqual(rows[1], {
      id: "pk_2",
      name: null,
      aaguid: null,
      deviceType: null,
      backedUp: false,
      createdAt: "2026-02-03T04:05:06.000Z",
    });
    assert.deepEqual(rows[2], {
      id: "pk_3",
      name: null,
      aaguid: null,
      deviceType: null,
      backedUp: false,
      createdAt: null,
    });
  });

  it("returns an empty list for non-array payloads", () => {
    assert.deepEqual(normalizePasskeys(null), []);
    assert.deepEqual(normalizePasskeys(undefined), []);
    assert.deepEqual(normalizePasskeys({ id: "pk_1" }), []);
    assert.deepEqual(normalizePasskeys([]), []);
  });
});
