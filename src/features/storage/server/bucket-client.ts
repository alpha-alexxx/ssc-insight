import "server-only";
import { storageConfig } from "@/features/storage/server/storage-config";
import { storageTarget } from "@/features/storage/config-core";
import { StorageError } from "@/features/storage/errors";
import {
  classifyStorageFailure,
  isRetryableStorageStatus,
  retryDelayMs,
  STORAGE_RETRY_ATTEMPTS,
} from "@/features/storage/s3-error";
import { EMPTY_SHA256, presignPath, sha256Hex, signHeaders } from "@/features/storage/sigv4-core";

/**
 * The four S3 calls this app makes, and nothing else.
 *
 * Every request is signed per call (SigV4 signatures expire, so a cached one is
 * a bug waiting for a clock skew), sent with `redirect: "error"` so a 3xx can
 * never silently re-POST a signed body somewhere else, and bounded by a
 * timeout shorter than any route's `maxDuration`.
 */

const TIMEOUT_MS = 15_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

type Target = {
  host: string;
  path: string;
  protocol: "http" | "https";
  region: string;
  keyId: string;
  applicationKey: string;
};

function target(key: string): Target {
  const config = storageConfig();
  if (!config.enabled) {
    throw new StorageError(
      "STORAGE_UNCONFIGURED",
      "Cloud storage is not configured on this deployment.",
      503,
    );
  }
  const { host, path } = storageTarget(config, key);
  return {
    host,
    path,
    protocol: config.endpointProtocol,
    region: config.region,
    keyId: config.keyId,
    applicationKey: config.applicationKey,
  };
}

function unavailable(cause: unknown, status?: number): StorageError {
  // Log the shape, never the credentials or the signed URL.
  console.error("Cloud storage request failed", {
    name: cause instanceof Error ? cause.name : "UnknownError",
    status: status ?? 0,
  });
  return new StorageError(
    "STORAGE_UNAVAILABLE",
    "Cloud storage is not responding right now. Try again shortly.",
    503,
  );
}

/**
 * What a failed response actually means.
 *
 * A 403 `SignatureDoesNotMatch` is not "the provider is down" — it is "these
 * credentials are not valid", and the operator fixes it in a different place
 * entirely. The body is read (bounded) for the provider's own error code and
 * classified by `s3-error.ts`.
 */
async function failedResponse(response: Response): Promise<StorageError> {
  const body = await response.text().catch(() => "");
  const failure = classifyStorageFailure({ status: response.status, body });
  console.error("Cloud storage request failed", {
    status: response.status,
    providerCode: failure.providerCode,
    code: failure.code,
  });
  return new StorageError(failure.code, failure.message, failure.status);
}

/**
 * A plain ArrayBuffer for fetch's BodyInit.
 *
 * The copy is deliberate: a `Uint8Array` may be backed by a SharedArrayBuffer,
 * which `BodyInit` does not accept, and a request body must be an unambiguous
 * snapshot of the bytes we hashed for the signature.
 */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

async function send(
  method: "PUT" | "GET" | "DELETE" | "HEAD",
  key: string,
  options: { body?: Uint8Array; contentType?: string } = {},
): Promise<Response> {
  const account = target(key);
  const url = `${account.protocol}://${account.host}${account.path}`;
  const payloadHash = options.body ? sha256Hex(options.body) : EMPTY_SHA256;

  let lastResponse: Response | null = null;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= STORAGE_RETRY_ATTEMPTS; attempt += 1) {
    if (attempt > 1) await sleep(retryDelayMs(attempt));
    // Each attempt signs fresh: an x-amz-date from a previous attempt could
    // already be past its validity window by the time the retry leaves.
    const signed = signHeaders({
      method,
      host: account.host,
      path: account.path,
      payloadHash,
      headers: options.contentType ? { "content-type": options.contentType } : undefined,
      accessKeyId: account.keyId,
      secretAccessKey: account.applicationKey,
      region: account.region,
      now: new Date(),
    });
    // `host` is signed but never sent as a header: fetch derives it from the URL,
    // and the value it derives is the one that was signed.
    const {
      authorization,
      "x-amz-content-sha256": contentSha,
      "x-amz-date": amzDateHeader,
    } = signed;
    const headers: Record<string, string> = {
      authorization,
      "x-amz-content-sha256": contentSha,
      "x-amz-date": amzDateHeader,
      ...(options.contentType ? { "content-type": options.contentType } : {}),
    };

    try {
      const response = await fetch(url, {
        method,
        headers,
        // A plain ArrayBuffer is a legal BodyInit everywhere this runs, and it
        // is byte-identical to what `payloadHash` above signs. Re-created per
        // attempt so a consumed body can never poison a retry.
        body: options.body ? toArrayBuffer(options.body) : undefined,
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (isRetryableStorageStatus(response.status)) {
        // Drain the failed body so the socket is not held by a pending read.
        await response.body?.cancel().catch(() => undefined);
        lastResponse = response;
        continue;
      }
      return response;
    } catch (error) {
      lastError = error;
      continue;
    }
  }
  // Every attempt was transient-sick: hand back the last response for the
  // caller's classifier (it logs the provider code), or the last network error.
  if (lastResponse) return lastResponse;
  throw unavailable(lastError);
}

export async function putObject(
  key: string,
  bytes: Uint8Array,
  contentType: string,
): Promise<void> {
  const response = await send("PUT", key, { body: bytes, contentType });
  if (!response.ok) throw await failedResponse(response);
}

/** The bytes, for the vision path and the document parsers. */
export async function getObject(key: string): Promise<Uint8Array> {
  const response = await send("GET", key);
  if (response.status === 404)
    throw new StorageError(
      "STORAGE_NOT_FOUND",
      "That file is no longer in cloud storage. Attach it again.",
      404,
    );
  if (!response.ok) throw await failedResponse(response);
  try {
    return new Uint8Array(await response.arrayBuffer());
  } catch (error) {
    throw unavailable(error);
  }
}

/** A missing object is the desired end state, so 404 is success here. */
export async function deleteObject(key: string): Promise<void> {
  const response = await send("DELETE", key);
  if (!response.ok && response.status !== 404) throw await failedResponse(response);
}

export async function objectExists(key: string): Promise<boolean> {
  const response = await send("HEAD", key);
  if (response.status === 404) return false;
  if (!response.ok) throw await failedResponse(response);
  return true;
}

/**
 * The object's real size, or null when it isn't there.
 *
 * `complete` runs this against the browser's claim: a truncated or abandoned
 * PUT is refused here rather than written into the library as a broken file.
 */
export async function headObjectSize(key: string): Promise<number | null> {
  const response = await send("HEAD", key);
  if (response.status === 404) return null;
  if (!response.ok) throw await failedResponse(response);
  const length = response.headers.get("content-length");
  const parsed = Number(length);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * A presigned PUT for one large upload.
 *
 * The signature binds the content type the browser must send, so the object
 * cannot be re-tagged after the fact; the size is checked at `complete`
 * instead, because S3 presigned URLs cannot sign a length. The URL is valid
 * for `presignTtlSeconds` and nothing else — it is not a session, not a share.
 */
export function presignPutUrl(
  key: string,
  contentType: string,
): { url: string; headers: Record<string, string> } {
  const account = target(key);
  const config = storageConfig();
  const headers = { "content-type": contentType };

  const { path, query } = presignPath({
    method: "PUT",
    host: account.host,
    path: account.path,
    headers,
    expiresSeconds: config.presignTtlSeconds,
    accessKeyId: account.keyId,
    secretAccessKey: account.applicationKey,
    region: account.region,
    now: new Date(),
  });

  return {
    url: `${account.protocol}://${account.host}${path}?${query}`,
    headers,
  };
}

/**
 * A short-lived GET URL. The bucket stays private and no key ever reaches the
 * browser — the signature in the query string *is* the authorisation, scoped to
 * one object and a few minutes.
 *
 * `downloadName` switches the response to an attachment; the parameter is
 * signed, so it cannot be swapped by the browser afterwards.
 */
export function signedGetUrl(
  key: string,
  options: { downloadName?: string; ttlSeconds?: number } = {},
): string {
  const account = target(key);
  const ttl = options.ttlSeconds ?? storageConfig().signedUrlTtlSeconds;
  const query = options.downloadName
    ? {
        "response-content-disposition": `attachment; filename="${options.downloadName
          .replace(/["\\]/g, "")
          .slice(0, 120)}"`,
      }
    : undefined;

  const { path, query: signedQuery } = presignPath({
    method: "GET",
    host: account.host,
    path: account.path,
    query,
    expiresSeconds: ttl,
    accessKeyId: account.keyId,
    secretAccessKey: account.applicationKey,
    region: account.region,
    now: new Date(),
  });

  return `${account.protocol}://${account.host}${path}?${signedQuery}`;
}
