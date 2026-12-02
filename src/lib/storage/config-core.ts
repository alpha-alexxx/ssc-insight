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
 * code change.
 */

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
  maxFileBytes: number;
  quotaBytes: number;
  quotaFiles: number;
};

/** Vercel caps request bodies near 4.5 MB and uploads proxy through the app,
 * so no configured value may exceed this. B2, R2 and S3 all accept far more;
 * the ceiling is ours, not theirs. */
export const STORAGE_MAX_FILE_BYTES_CAP = 4 * 1024 * 1024;

const DEFAULTS = {
  signedUrlTtlSeconds: 300,
  maxFileBytes: STORAGE_MAX_FILE_BYTES_CAP,
  quotaBytes: 1024 * 1024 * 1024,
  quotaFiles: 500,
} as const;

/** Bounds for the two knobs a deployment may legitimately want to change. */
const TTL_MIN = 60;
const TTL_MAX = 3600;

const REQUIRED_KEYS = [
  "STORAGE_ENDPOINT",
  "STORAGE_REGION",
  "STORAGE_BUCKET",
  "STORAGE_KEY_ID",
  "STORAGE_APPLICATION_KEY",
] as const;

function read(env: Record<string, string | undefined>, key: string): string {
  return (env[key] ?? "").trim();
}

function bool(value: string): boolean {
  return value.toLowerCase() === "true";
}

/** Clamp a numeric env value; anything unparseable falls back to the default. */
function number(
  value: string,
  fallback: number,
  min: number,
  max: number,
): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.min(max, Math.max(min, Math.floor(parsed)));
}

function parseEndpoint(endpoint: string): {
  host: string;
  protocol: "http" | "https";
} | null {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname || url.pathname !== "/" || url.search || url.hash)
    return null;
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
export function parseStorageConfig(
  env: Record<string, string | undefined>,
): StorageConfig {
  const endpoint = read(env, "STORAGE_ENDPOINT").replace(/\/+$/, "");
  const region = read(env, "STORAGE_REGION");
  const bucket = read(env, "STORAGE_BUCKET");
  const keyId = read(env, "STORAGE_KEY_ID");
  const applicationKey = read(env, "STORAGE_APPLICATION_KEY");

  const present = REQUIRED_KEYS.filter((key) => read(env, key).length > 0);
  const parsed = parseEndpoint(endpoint);

  const base: StorageConfig = {
    enabled: false,
    reason: "unconfigured",
    endpoint,
    endpointHost: parsed?.host ?? "",
    endpointProtocol: parsed?.protocol ?? "https",
    region,
    bucket,
    keyId,
    applicationKey,
    pathStyle: bool(read(env, "STORAGE_PATH_STYLE")),
    signedUrlTtlSeconds: number(
      read(env, "STORAGE_SIGNED_URL_TTL_SECONDS"),
      DEFAULTS.signedUrlTtlSeconds,
      TTL_MIN,
      TTL_MAX,
    ),
    maxFileBytes: number(
      read(env, "STORAGE_MAX_FILE_BYTES"),
      DEFAULTS.maxFileBytes,
      1024,
      STORAGE_MAX_FILE_BYTES_CAP,
    ),
    quotaBytes: number(
      read(env, "STORAGE_QUOTA_BYTES"),
      DEFAULTS.quotaBytes,
      1024 * 1024,
      Number.MAX_SAFE_INTEGER,
    ),
    quotaFiles: number(
      read(env, "STORAGE_QUOTA_FILES"),
      DEFAULTS.quotaFiles,
      1,
      Number.MAX_SAFE_INTEGER,
    ),
  };

  // Nothing configured at all: the feature simply does not exist here.
  if (present.length === 0) return base;

  // Anything configured but not everything, or an endpoint the signer cannot
  // address, is an incomplete setup — never a silent half-working surface.
  if (present.length !== REQUIRED_KEYS.length || !parsed)
    return { ...base, reason: "incomplete" };

  if (bool(read(env, "STORAGE_DISABLED")))
    return { ...base, reason: "disabled" };

  return { ...base, enabled: true, reason: "ready" };
}

/**
 * Where a key actually lives on the wire.
 *
 * Virtual-hosted style is the default because it is what B2, R2 and S3 all
 * serve out of the box (`<bucket>.<endpoint host>`). `STORAGE_PATH_STYLE=true`
 * switches to `/<bucket>/<key>`, which is what local MinIO wants.
 */
export function storageTarget(
  config: StorageConfig,
  key: string,
): { host: string; path: string } {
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
