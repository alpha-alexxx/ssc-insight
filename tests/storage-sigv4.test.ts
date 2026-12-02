import { test } from "node:test";
import assert from "node:assert/strict";
import {
  amzDate,
  canonicalRequest,
  presignPath,
  sha256Hex,
  signingKey,
  signHeaders,
  EMPTY_SHA256,
  UNSIGNED_PAYLOAD,
  type SignInput,
} from "../src/lib/storage/sigv4-core";
import { encodeRfc3986, storageTarget } from "../src/lib/storage/config-core";

/**
 * SigV4 is the one piece of this feature that fails silently: a wrong byte in
 * the canonical request produces a perfectly well-formed signature that AWS
 * rejects with "SignatureDoesNotMatch" and nothing else. So the pipeline is
 * pinned here — the key derivation against AWS's own published vector, and the
 * canonical request against the rules from the specification.
 */

const FIXTURE: SignInput = {
  method: "PUT",
  host: "bucket.s3.us-west-004.backblazeb2.com",
  path: "/v1/abc/def.png",
  payloadHash: sha256Hex("hello"),
  headers: { "content-type": "image/png" },
  accessKeyId: "AKIAIOSFODNN7EXAMPLE",
  secretAccessKey: "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
  region: "us-west-004",
  now: new Date("2026-12-02T09:15:00.000Z"),
};

test("signing key matches the published AWS derivation vector", () => {
  // The worked example in the SigV4 documentation: secret
  // wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY, 20150830, us-east-1, iam.
  // Matching this proves the four HMAC steps and their order.
  const key = signingKey(
    "wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY",
    "20150830",
    "us-east-1",
    "iam",
  );
  assert.equal(
    key.toString("hex"),
    "c4afb1cc5771d871763a393e44b703571b55cc28424d1a5e86da6ed3c154a4b9",
  );
});

test("amazon date format is ISO 8601 without separators or milliseconds", () => {
  assert.equal(amzDate(new Date("2013-05-24T00:00:00.000Z")), "20130524T000000Z");
  assert.equal(amzDate(new Date("2026-12-02T09:15:07.123Z")), "20261202T091507Z");
});

test("canonical request lists headers lowercased, sorted, one per line", () => {
  const { request, signedHeaders } = canonicalRequest(FIXTURE);
  const lines = request.split("\n");

  assert.equal(lines[0], "PUT");
  assert.equal(lines[1], "/v1/abc/def.png");
  // Empty query string still occupies its line.
  assert.equal(lines[2], "");
  // host, then content-type, then the two x-amz-* headers — alphabetical.
  assert.equal(lines[3], "content-type:image/png");
  assert.equal(lines[4], "host:bucket.s3.us-west-004.backblazeb2.com");
  assert.equal(lines[5], `x-amz-content-sha256:${sha256Hex("hello")}`);
  assert.equal(lines[6], "x-amz-date:20261202T091500Z");
  assert.equal(
    signedHeaders,
    "content-type;host;x-amz-content-sha256;x-amz-date",
  );
  // The payload hash is the final line, unprefixed.
  assert.equal(lines.at(-1), sha256Hex("hello"));
});

test("header whitespace is trimmed and collapsed, never dropped", () => {
  const { request } = canonicalRequest({
    ...FIXTURE,
    headers: { "  content-type": "  image/png   charset=utf-8  " },
  });
  assert.ok(request.includes("\ncontent-type:image/png charset=utf-8\n"));
});

test("query parameters are encoded and sorted by encoded key", () => {
  const { canonicalQuery, request } = canonicalRequest({
    ...FIXTURE,
    method: "GET",
    query: { "X-Amz-Date": "20261202T091500Z", "X-Amz-Expires": "300" },
  });
  assert.equal(
    canonicalQuery,
    "X-Amz-Date=20261202T091500Z&X-Amz-Expires=300",
  );
  assert.ok(request.includes("\n" + canonicalQuery + "\n"));
});

test("RFC 3986 encoding leaves only unreserved characters alone", () => {
  assert.equal(encodeRfc3986("a b"), "a%20b");
  assert.equal(encodeRfc3986("a+b"), "a%2Bb");
  assert.equal(encodeRfc3986("~-._"), "~-._");
  // Four characters encodeURIComponent leaves alone and SigV4 does not.
  assert.equal(encodeRfc3986("!'()*"), "%21%27%28%29%2A");
});

test("an object key keeps its slashes and encodes everything else", () => {
  const config = {
    endpoint: "https://s3.us-west-004.backblazeb2.com",
    endpointHost: "s3.us-west-004.backblazeb2.com",
    bucket: "my-bucket",
    pathStyle: false,
  } as Parameters<typeof storageTarget>[0];

  assert.deepEqual(storageTarget(config, "v1/abc/def.png"), {
    host: "my-bucket.s3.us-west-004.backblazeb2.com",
    path: "/v1/abc/def.png",
  });
  // Virtual-host style by default; path style for MinIO-style endpoints.
  assert.deepEqual(storageTarget({ ...config, pathStyle: true }, "a b/c.png"), {
    host: "s3.us-west-004.backblazeb2.com",
    path: "/my-bucket/a%20b/c.png",
  });
});

test("signed headers carry host, date, payload hash and one credential scope", () => {
  const headers = signHeaders(FIXTURE);
  assert.equal(headers.host, FIXTURE.host);
  assert.equal(headers["x-amz-content-sha256"], sha256Hex("hello"));
  assert.equal(headers["x-amz-date"], "20261202T091500Z");
  assert.match(
    headers.authorization,
    /^AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE\/20261202\/us-west-004\/s3\/aws4_request, SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
  );
});

test("the signature is stable for a fixed clock and changes with the payload", () => {
  const first = signHeaders(FIXTURE).authorization;
  assert.equal(signHeaders(FIXTURE).authorization, first);
  const other = signHeaders({
    ...FIXTURE,
    payloadHash: sha256Hex("hello!"),
  }).authorization;
  assert.notEqual(other, first);
  // A different day is a different scope, hence a different key.
  const later = signHeaders({
    ...FIXTURE,
    now: new Date("2026-12-03T09:15:00.000Z"),
  }).authorization;
  assert.notEqual(later, first);
});

test("presigned GET signs UNSIGNED-PAYLOAD and returns path plus query", () => {
  const { path, query } = presignPath({
    method: "GET",
    host: FIXTURE.host,
    path: "/v1/abc/def.png",
    expiresSeconds: 300,
    accessKeyId: FIXTURE.accessKeyId,
    secretAccessKey: FIXTURE.secretAccessKey,
    region: FIXTURE.region,
    now: FIXTURE.now,
  });

  assert.equal(path, "/v1/abc/def.png");
  const params = new URLSearchParams(query);
  assert.equal(params.get("X-Amz-Algorithm"), "AWS4-HMAC-SHA256");
  assert.equal(
    params.get("X-Amz-Credential"),
    "AKIAIOSFODNN7EXAMPLE/20261202/us-west-004/s3/aws4_request",
  );
  assert.equal(params.get("X-Amz-Date"), "20261202T091500Z");
  assert.equal(params.get("X-Amz-Expires"), "300");
  assert.equal(params.get("X-Amz-SignedHeaders"), "host");
  assert.match(params.get("X-Amz-Signature") ?? "", /^[0-9a-f]{64}$/);
  // The payload placeholder never appears in a URL a browser will send.
  assert.ok(!query.includes(UNSIGNED_PAYLOAD));
});

test("an expired-looking window is clamped to at least one second", () => {
  const { query } = presignPath({
    method: "GET",
    host: FIXTURE.host,
    path: "/k",
    expiresSeconds: 0,
    accessKeyId: FIXTURE.accessKeyId,
    secretAccessKey: FIXTURE.secretAccessKey,
    region: FIXTURE.region,
    now: FIXTURE.now,
  });
  assert.equal(new URLSearchParams(query).get("X-Amz-Expires"), "1");
});

test("a presigned request signs exactly the headers the URL advertises", () => {
  // The bug this pins: presigning must NOT reuse the header-signed canonical
  // request. That one folds `x-amz-content-sha256` and `x-amz-date` into the
  // header block, so the URL said `SignedHeaders=host` while the signature
  // committed to three headers — and every bucket answered
  // `SignatureDoesNotMatch` with no further explanation.
  const signed = presignPath({
    method: "PUT",
    host: FIXTURE.host,
    path: "/v1/abc/def.png",
    expiresSeconds: 900,
    accessKeyId: FIXTURE.accessKeyId,
    secretAccessKey: FIXTURE.secretAccessKey,
    region: FIXTURE.region,
    now: FIXTURE.now,
  });

  const advertised = new URLSearchParams(signed.query).get("X-Amz-SignedHeaders");
  const lines = signed.canonical.split("\n");
  const headerLines = lines.slice(3, 3 + (advertised?.split(";").length ?? 0));
  const names = headerLines.map((line) => line.split(":")[0]);

  assert.equal(advertised, "host");
  assert.deepEqual(names, ["host"], "only the advertised header is signed");
  assert.ok(!signed.canonical.includes("x-amz-date:"), "date lives in the query");
  assert.ok(
    !signed.canonical.includes("x-amz-content-sha256:"),
    "the payload placeholder lives in the final line, not as a header",
  );
  assert.equal(lines.at(-1), UNSIGNED_PAYLOAD);
  // The query string is signed sorted, with X-Amz-Signature never among the
  // inputs.
  const queryLine = lines[2];
  assert.ok(queryLine.startsWith("X-Amz-Algorithm="));
  assert.ok(!queryLine.includes("X-Amz-Signature"));
});

test("presigning a PUT and a GET differ only where the method does", () => {
  const base = {
    host: FIXTURE.host,
    path: "/v1/abc/def.png",
    expiresSeconds: 900,
    accessKeyId: FIXTURE.accessKeyId,
    secretAccessKey: FIXTURE.secretAccessKey,
    region: FIXTURE.region,
    now: FIXTURE.now,
  };
  const put = presignPath({ ...base, method: "PUT" });
  const get = presignPath({ ...base, method: "GET" });
  assert.notEqual(
    new URLSearchParams(put.query).get("X-Amz-Signature"),
    new URLSearchParams(get.query).get("X-Amz-Signature"),
    "the method is part of the canonical request",
  );
  assert.ok(put.canonical.startsWith("PUT\n"));
  assert.ok(get.canonical.startsWith("GET\n"));
});

test("an empty body hashes to the canonical empty SHA-256", () => {
  assert.equal(sha256Hex(new Uint8Array()), EMPTY_SHA256);
});
