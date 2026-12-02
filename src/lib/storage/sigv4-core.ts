import { createHash, createHmac } from "node:crypto";
import { encodeRfc3986 } from "./config-core";

/**
 * AWS Signature Version 4, the whole of it, in one pure module.
 *
 * Why hand-rolled rather than an SDK: this app makes exactly four S3 calls
 * (PutObject, GetObject, DeleteObject, and a presigned GetObject) and it has no
 * AWS dependency anywhere. A 200-line signer that is unit-tested against the
 * published vectors is smaller, auditable and cold-starts faster than
 * `@aws-sdk/client-s3` — and the whole canonical-request pipeline becomes
 * something a test can assert line by line instead of a black box.
 *
 * The rules that actually bite, and are therefore encoded explicitly here:
 *  - the canonical URI is the URI-encoded path, encoded ONCE (S3 only) —
 *  - the query string is sorted by encoded key and encoded with RFC 3986,
 *  - header names are lowercased, values are trimmed and inner runs of
 *    whitespace collapsed, then sorted,
 *  - `x-amz-content-sha256` is REQUIRED by S3 on every request,
 *  - a presigned URL signs the literal string `UNSIGNED-PAYLOAD`.
 */

export const EMPTY_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export const UNSIGNED_PAYLOAD = "UNSIGNED-PAYLOAD";

const ALGORITHM = "AWS4-HMAC-SHA256";

export type SignInput = {
  method: string;
  /** Host the request is sent to, including the bucket for virtual-host style. */
  host: string;
  /** Already-encoded absolute path, e.g. `/v1/abc/def.png`. */
  path: string;
  query?: Record<string, string | undefined>;
  /** Extra headers to sign (range, content-type…). `host` is added for you. */
  headers?: Record<string, string>;
  /** Hex SHA-256 of the body, or `UNSIGNED-PAYLOAD`. */
  payloadHash: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  /** Defaults to `s3`; every S3-compatible provider uses it. */
  service?: string;
  now: Date;
};

export function sha256Hex(value: string | Uint8Array): string {
  return createHash("sha256").update(value).digest("hex");
}

function hmac(key: string | Buffer, data: string): Buffer {
  return createHmac("sha256", key).update(data, "utf8").digest();
}

/** `20130524T000000Z` — the only date format SigV4 accepts. */
export function amzDate(now: Date): string {
  return now.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

/** The scope's short date: `20130524`. */
export function dateStamp(now: Date): string {
  return amzDate(now).slice(0, 8);
}

function credentialScope(now: Date, region: string, service: string): string {
  return `${dateStamp(now)}/${region}/${service}/aws4_request`;
}

function canonicalQuery(query: Record<string, string | undefined>): string {
  return Object.entries(query)
    .filter((entry): entry is [string, string] => entry[1] !== undefined)
    .map(([key, value]) => [encodeRfc3986(key), encodeRfc3986(value)] as const)
    .sort((a, b) => (a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1))
    .map(([key, value]) => `${key}=${value}`)
    .join("&");
}

/** Lowercase, trim, collapse inner whitespace, sort — then serialise. */
function canonicalHeaders(headers: Record<string, string>): {
  serialised: string;
  signed: string;
} {
  const normalised = Object.entries(headers)
    .map(([key, value]) => [
      key.toLowerCase().trim(),
      value.trim().replace(/\s+/g, " "),
    ] as const)
    .filter(([key]) => key.length > 0)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  return {
    serialised: normalised.map(([key, value]) => `${key}:${value}\n`).join(""),
    signed: normalised.map(([key]) => key).join(";"),
  };
}

/** Everything the signature commits to, as a string a test can read. */
export function canonicalRequest(input: SignInput): {
  request: string;
  signedHeaders: string;
  canonicalQuery: string;
} {
  const headers = canonicalHeaders({
    host: input.host,
    "x-amz-content-sha256": input.payloadHash,
    "x-amz-date": amzDate(input.now),
    ...input.headers,
  });
  const query = canonicalQuery(input.query ?? {});

  return {
    request: [
      input.method.toUpperCase(),
      input.path,
      query,
      headers.serialised,
      headers.signed,
      input.payloadHash,
    ].join("\n"),
    signedHeaders: headers.signed,
    canonicalQuery: query,
  };
}

export function stringToSign(
  input: SignInput,
  canonical: string,
): string {
  return [
    ALGORITHM,
    amzDate(input.now),
    credentialScope(input.now, input.region, input.service ?? "s3"),
    sha256Hex(canonical),
  ].join("\n");
}

/**
 * The four-step key derivation. Each step is a MAC over the previous one, which
 * is why the secret never travels and why a leaked signature cannot be replayed
 * outside its one-day scope.
 */
export function signingKey(
  secretAccessKey: string,
  stamp: string,
  region: string,
  service: string,
): Buffer {
  const dateKey = hmac(`AWS4${secretAccessKey}`, stamp);
  const regionKey = hmac(dateKey, region);
  const serviceKey = hmac(regionKey, service);
  return hmac(serviceKey, "aws4_request");
}

function signature(input: SignInput, canonical: string): string {
  const service = input.service ?? "s3";
  return createHmac(
    "sha256",
    signingKey(
      input.secretAccessKey,
      dateStamp(input.now),
      input.region,
      service,
    ),
  )
    .update(stringToSign(input, canonical), "utf8")
    .digest("hex");
}

/**
 * Headers for a request that is about to be sent. `host` is returned too: some
 * fetch implementations drop it, and S3 then rejects the signature.
 */
export function signHeaders(input: SignInput): Record<string, string> {
  const { request, signedHeaders } = canonicalRequest(input);
  const signatureHex = signature(input, request);
  return {
    host: input.host,
    "x-amz-date": amzDate(input.now),
    "x-amz-content-sha256": input.payloadHash,
    authorization:
      `${ALGORITHM} Credential=${input.accessKeyId}/${credentialScope(
        input.now,
        input.region,
        input.service ?? "s3",
      )}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signatureHex}`,
  };
}

/**
 * A presigned GET: the signature moves into the query string, so a browser can
 * read a private object for a bounded window without ever holding a key.
 *
 * `UNSIGNED-PAYLOAD` is not an optimisation here — a presigned GET has no body,
 * and the browser cannot compute a payload hash anyway.
 *
 * Returns the path and its query separately; composing an absolute URL is the
 * caller's job, so this module never has to guess a protocol.
 *
 * **The canonical request here is NOT the header-signed one.** SigV4 presigning
 * signs only the headers named in `X-Amz-SignedHeaders`, and `x-amz-date` /
 * `x-amz-content-sha256` travel in the query string instead of as headers. It
 * therefore cannot reuse `canonicalRequest()`, which always folds those two
 * headers in: doing so signed three headers while advertising `SignedHeaders=host`
 * and every B2 PUT answered `SignatureDoesNotMatch`.
 */
export function presignPath(
  input: Omit<SignInput, "payloadHash"> & { expiresSeconds: number },
): { path: string; query: string; canonical: string } {
  const service = input.service ?? "s3";
  const scope = credentialScope(input.now, input.region, service);
  const signed = canonicalHeaders({
    host: input.host,
    ...input.headers,
  });
  const query: Record<string, string> = {
    ...(input.query as Record<string, string> | undefined),
    "X-Amz-Algorithm": ALGORITHM,
    "X-Amz-Credential": `${input.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate(input.now),
    "X-Amz-Expires": String(Math.max(1, Math.floor(input.expiresSeconds))),
    "X-Amz-SignedHeaders": signed.signed,
  };

  // Exactly the signed headers, in the canonical order `signed.serialised`
  // already produced — plus UNSIGNED-PAYLOAD as the final line.
  const canonical = [
    input.method.toUpperCase(),
    input.path,
    canonicalQuery(query),
    signed.serialised,
    signed.signed,
    UNSIGNED_PAYLOAD,
  ].join("\n");

  const stringToSignValue = [
    ALGORITHM,
    amzDate(input.now),
    scope,
    sha256Hex(canonical),
  ].join("\n");

  const signatureHex = createHmac(
    "sha256",
    signingKey(input.secretAccessKey, dateStamp(input.now), input.region, service),
  )
    .update(stringToSignValue, "utf8")
    .digest("hex");

  return {
    path: input.path,
    query: canonicalQuery({ ...query, "X-Amz-Signature": signatureHex }),
    // Returned so a test can assert the one thing that cannot be seen from the
    // URL alone: that the canonical request signs EXACTLY the headers the URL
    // advertises in `X-Amz-SignedHeaders`.
    canonical,
  };
}
