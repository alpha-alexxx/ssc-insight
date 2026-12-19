/**
 * Cloud-storage configuration, parsed once from the environment.
 *
 * Pure by construction: it takes an env object and returns a value, so every
 * state — ready, unconfigured, half-configured, explicitly disabled — is a unit
 * test rather than a manual experiment against a real bucket.
 *
 * The backend is S3-compatible rather than Backblaze-specific. B2, R2 and S3
 * all differ only in `endpoint` and `region`, which is exactly what these
 * fields carry, so swapping providers is an environment change and never a
 * code change. The shared parse primitives live in `env-core.ts`, next to
 * the env contract that declares these variables.
 */

// Relative import: config-core is also loaded by next.config.ts, whose
// compiler does not rewrite tsconfig path aliases.
import { envBoolTrue, envInt, envTrimmed, STORAGE_REQUIRED_KEYS } from "../../platform/env-core";

/** Why storage is or is not usable. `enabled` is derived from this, so a
 * caller cannot read `enabled: true` and a reason at the same time. */
export type StorageReason = "ready" | "unconfigured" | "incomplete" | "disabled";

export type StorageConfig = {
  enabled: boolean;
  reason: StorageReason;
  /** Origin only, no trailing slash, e.g. `https://s3.us-west-004.backblazeb2.com`. */
  endpoint: string;
  /** Host portion of `endpoint`; every signature is computed against it. */
  endpointHost: string;
  endpointProtocol: "http" | "https";
  region: string;
  bucket: string;
  keyId: string;
  applicationKey: string;
  /** Path-style addressing, for MinIO and other S3 look-alikes. */
  pathStyle: boolean;
  signedUrlTtlSeconds: number;
  /** The proxied-request ceiling (the platform's body cap). */
  maxFileBytes: number;
  /** The real per-file ceiling; anything above `maxFileBytes` uses presign. */
  maxUploadBytes: number;
  /** How long a presigned PUT stays valid. */
  presignTtlSeconds: number;
  quotaBytes: number;
  quotaFiles: number;
};

/** Vercel caps request bodies near 4.5 MB and uploads proxy through the app,
 * so no configured value may exceed this. B2, R2 and S3 all accept far more;
 * the ceiling is ours, not theirs. */
export const STORAGE_MAX_FILE_BYTES_CAP = 4 * 1024 * 1024;

/** The per-file cap for a direct (presigned) upload. */
export const STORAGE_MAX_UPLOAD_BYTES_CAP = 100 * 1024 * 1024;

const DEFAULTS = {
  signedUrlTtlSeconds: 300,
  maxFileBytes: STORAGE_MAX_FILE_BYTES_CAP,
  maxUploadBytes: STORAGE_MAX_UPLOAD_BYTES_CAP,
  presignTtlSeconds: 900,
  quotaBytes: 1024 * 1024 * 1024,
  quotaFiles: 500,
} as const;

/** Bounds for the knobs a deployment may legitimately want to change. */
const TTL_MIN = 60;
const TTL_MAX = 3600;
const PRESIGN_TTL_MIN = 300;
const PRESIGN_TTL_MAX = 3600;

function parseEndpoint(endpoint: string): {
  host: string;
  protocol: "http" | "https";
} | null {
  // Backblaze's console prints the S3 endpoint WITHOUT a scheme
  // (`s3.us-west-004.backblazeb2.com`), and that is what everybody pastes, so a
  // bare host is completed rather than reported as a configuration error. A
  // value that already carries a scheme is used as given.
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(endpoint) ? endpoint : `https://${endpoint}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname || url.pathname !== "/" || url.search || url.hash) return null;
  return {
    host: url.host,
    protocol: url.protocol === "http:" ? "http" : "https",
  };
}

/**
 * A blank environment is not an error — it is the normal state of a fresh
 * clone, of CI and of any deployment that does not want the feature. But a
 * *partial* environment is a mistake worth naming, because it would otherwise
 * surface as a runtime 503 at upload time instead of at boot.
 */
export function parseStorageConfig(env: Record<string, string | undefined>): StorageConfig {
  const endpoint = envTrimmed(env, "STORAGE_ENDPOINT").replace(/\/+$/, "");
  const region = envTrimmed(env, "STORAGE_REGION");
  const bucket = envTrimmed(env, "STORAGE_BUCKET");
  const keyId = envTrimmed(env, "STORAGE_KEY_ID");
  const applicationKey = envTrimmed(env, "STORAGE_APPLICATION_KEY");

  const present = STORAGE_REQUIRED_KEYS.filter((key) => envTrimmed(env, key).length > 0);
  const parsed = parseEndpoint(endpoint);

  const base: StorageConfig = {
    enabled: false,
    reason: "unconfigured",
    // Normalised, so a caller never sees a scheme-less endpoint back.
    endpoint: parsed ? `${parsed.protocol}://${parsed.host}` : endpoint,
    endpointHost: parsed?.host ?? "",
    endpointProtocol: parsed?.protocol ?? "https",
    region,
    bucket,
    keyId,
    applicationKey,
    pathStyle: envBoolTrue(env, "STORAGE_PATH_STYLE"),
    signedUrlTtlSeconds: envInt(env, "STORAGE_SIGNED_URL_TTL_SECONDS", {
      fallback: DEFAULTS.signedUrlTtlSeconds,
      min: TTL_MIN,
      max: TTL_MAX,
      nonPositive: "default",
    }),
    maxFileBytes: envInt(env, "STORAGE_MAX_FILE_BYTES", {
      fallback: DEFAULTS.maxFileBytes,
      min: 1024,
      max: STORAGE_MAX_FILE_BYTES_CAP,
      nonPositive: "default",
    }),
    maxUploadBytes: envInt(env, "STORAGE_MAX_UPLOAD_BYTES", {
      fallback: DEFAULTS.maxUploadBytes,
      min: STORAGE_MAX_FILE_BYTES_CAP,
      max: STORAGE_MAX_UPLOAD_BYTES_CAP,
      nonPositive: "default",
    }),
    presignTtlSeconds: envInt(env, "STORAGE_PRESIGN_TTL_SECONDS", {
      fallback: DEFAULTS.presignTtlSeconds,
      min: PRESIGN_TTL_MIN,
      max: PRESIGN_TTL_MAX,
      nonPositive: "default",
    }),
    quotaBytes: envInt(env, "STORAGE_QUOTA_BYTES", {
      fallback: DEFAULTS.quotaBytes,
      min: 1024 * 1024,
      max: Number.MAX_SAFE_INTEGER,
      nonPositive: "default",
    }),
    quotaFiles: envInt(env, "STORAGE_QUOTA_FILES", {
      fallback: DEFAULTS.quotaFiles,
      min: 1,
      max: Number.MAX_SAFE_INTEGER,
      nonPositive: "default",
    }),
  };

  // Nothing configured at all: the feature simply does not exist here.
  if (present.length === 0) return base;

  // Anything configured but not everything, or an endpoint the signer cannot
  // address, is an incomplete setup — never a silent half-working surface.
  if (present.length !== STORAGE_REQUIRED_KEYS.length || !parsed)
    return { ...base, reason: "incomplete" };

  if (envBoolTrue(env, "STORAGE_DISABLED")) return { ...base, reason: "disabled" };

  return { ...base, enabled: true, reason: "ready" };
}

/**
 * Where a key actually lives on the wire.
 *
 * Virtual-hosted style is the default because it is what B2, R2 and S3 all
 * serve out of the box (`<bucket>.<endpoint host>`). `STORAGE_PATH_STYLE=true`
 * switches to `/<bucket>/<key>`, which is what local MinIO wants.
 */
export function storageTarget(config: StorageConfig, key: string): { host: string; path: string } {
  const objectPath = `/${key
    .split("/")
    .map((segment) => encodeRfc3986(segment))
    .join("/")}`;
  if (config.pathStyle) {
    return {
      host: config.endpointHost,
      path: `/${encodeRfc3986(config.bucket)}${objectPath}`,
    };
  }
  return {
    host: `${config.bucket}.${config.endpointHost}`,
    path: objectPath,
  };
}

/**
 * The host a thumbnail actually comes from, as `next/image` needs it.
 *
 * `remotePatterns` must name the exact host the browser will be handed, and
 * that host is NOT always `endpointHost`: virtual-hosted addressing (the
 * default for B2, R2 and S3) puts the bucket in front of it, while
 * `STORAGE_PATH_STYLE=true` keeps the bucket in the path. Both cases are
 * derived here from the same contract `storageTarget` uses, so `next.config`
 * can allow exactly one origin without re-deriving anything or reading
 * `process.env` itself.
 *
 * `local` marks a private-network store (MinIO in development): the image
 * optimizer refuses local addresses unless `dangerouslyAllowLocalIP` is set, so
 * the caller needs to know whether it is looking at one. It is deliberately
 * optimistic only for names that cannot be public.
 */
export function storageImageHost(
  config: StorageConfig,
): { protocol: "http" | "https"; hostname: string; port?: number; local: boolean } | null {
  if (!config.enabled) return null;
  const { host } = storageTarget(config, "thumbnail");
  // `host` may carry a port (`localhost:9000`), which remotePatterns takes as
  // its own field rather than as part of the hostname.
  let hostname = host;
  let port: number | undefined;
  const colon = host.lastIndexOf(":");
  if (colon > 0 && !host.endsWith("]")) {
    const candidate = Number(host.slice(colon + 1));
    if (Number.isInteger(candidate) && candidate > 0) {
      hostname = host.slice(0, colon);
      port = candidate === 80 || candidate === 443 ? undefined : candidate;
    }
  }
  return {
    protocol: config.endpointProtocol,
    hostname,
    port,
    local: isLocalHostname(hostname),
  };
}

/** A hostname that can only ever be a private or loopback target. */
function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) return true;
  if (host === "::1" || host === "0.0.0.0") return true;
  const v4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!v4) return false;
  const [a, b] = [Number(v4[1]), Number(v4[2])];
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 169 && b === 254) ||
    a === 127
  );
}

/**
 * RFC 3986 encoding, which is what SigV4 wants and what `encodeURIComponent`
 * only almost does: it leaves `!'()*` alone, and those four characters change
 * the signature.
 */
export function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
