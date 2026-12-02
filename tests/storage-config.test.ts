import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseStorageConfig,
  STORAGE_MAX_FILE_BYTES_CAP,
} from "../src/lib/storage/config-core";

/**
 * A half-configured deployment must say so at boot, not at the first upload.
 * These are the five states the + menu and the upload route branch on, so each
 * one is pinned rather than inferred.
 */

const COMPLETE = {
  STORAGE_ENDPOINT: "https://s3.us-west-004.backblazeb2.com",
  STORAGE_REGION: "us-west-004",
  STORAGE_BUCKET: "ssc-insight-cloud",
  STORAGE_KEY_ID: "key-id",
  STORAGE_APPLICATION_KEY: "application-key",
};

test("a blank environment means the feature does not exist here", () => {
  const config = parseStorageConfig({});
  assert.equal(config.enabled, false);
  assert.equal(config.reason, "unconfigured");
  // Defaults are still usable, so a caller never has to null-check a limit.
  assert.equal(config.quotaBytes, 1024 * 1024 * 1024);
  assert.equal(config.quotaFiles, 500);
  assert.equal(config.signedUrlTtlSeconds, 300);
});

test("all five variables enable storage", () => {
  const config = parseStorageConfig(COMPLETE);
  assert.equal(config.enabled, true);
  assert.equal(config.reason, "ready");
  assert.equal(config.bucket, "ssc-insight-cloud");
  assert.equal(config.endpointHost, "s3.us-west-004.backblazeb2.com");
  assert.equal(config.endpointProtocol, "https");
  assert.equal(config.pathStyle, false);
});

test("a partial environment is incomplete, never silently enabled", () => {
  for (const key of Object.keys(COMPLETE)) {
    const env = { ...COMPLETE } as Record<string, string>;
    delete env[key];
    const config = parseStorageConfig(env);
    assert.equal(config.enabled, false, `missing ${key}`);
    assert.equal(config.reason, "incomplete", `missing ${key}`);
  }
});

test("an endpoint the signer cannot address is incomplete too", () => {
  for (const endpoint of [
    "not a url",
    "ftp://s3.example.com",
    "https://s3.example.com/path",
    "https://s3.example.com/?query=1",
  ]) {
    const config = parseStorageConfig({ ...COMPLETE, STORAGE_ENDPOINT: endpoint });
    assert.equal(config.enabled, false, endpoint);
    assert.equal(config.reason, "incomplete", endpoint);
  }
});

test("a scheme-less endpoint is completed, not rejected", () => {
  // Backblaze's console prints the S3 endpoint without a scheme, and that is
  // what gets pasted into .env. Treating it as a misconfiguration made a
  // perfectly good deployment report `incomplete` and hide the whole feature.
  const config = parseStorageConfig({
    ...COMPLETE,
    STORAGE_ENDPOINT: "S3.us-west-004.backblazeb2.com",
  });
  assert.equal(config.enabled, true);
  assert.equal(config.reason, "ready");
  assert.equal(config.endpointProtocol, "https");
  // Host comparison is case-insensitive, so the stored form is lowercased.
  assert.equal(config.endpointHost, "s3.us-west-004.backblazeb2.com");
  // The normalised endpoint is what callers see back.
  assert.equal(config.endpoint, "https://s3.us-west-004.backblazeb2.com");
});

test("trailing slashes on the endpoint are tolerated", () => {
  const config = parseStorageConfig({
    ...COMPLETE,
    STORAGE_ENDPOINT: "https://s3.us-west-004.backblazeb2.com///",
  });
  assert.equal(config.enabled, true);
  assert.equal(config.endpoint, "https://s3.us-west-004.backblazeb2.com");
  assert.equal(config.endpointHost, "s3.us-west-004.backblazeb2.com");
});

test("the kill switch wins over a fully configured deployment", () => {
  const config = parseStorageConfig({ ...COMPLETE, STORAGE_DISABLED: "true" });
  assert.equal(config.enabled, false);
  assert.equal(config.reason, "disabled");
  // The credentials are still parsed, so the status surface can explain itself.
  assert.equal(config.bucket, "ssc-insight-cloud");
});

test("path style is opt-in and defaults off", () => {
  assert.equal(parseStorageConfig(COMPLETE).pathStyle, false);
  assert.equal(
    parseStorageConfig({ ...COMPLETE, STORAGE_PATH_STYLE: "TRUE" }).pathStyle,
    true,
  );
});

test("numeric knobs clamp instead of trusting the environment", () => {
  const tiny = parseStorageConfig({
    ...COMPLETE,
    STORAGE_SIGNED_URL_TTL_SECONDS: "5",
    STORAGE_MAX_FILE_BYTES: "999999999",
    STORAGE_QUOTA_FILES: "0",
    STORAGE_QUOTA_BYTES: "not-a-number",
  });
  // A 5-second URL would break thumbnails mid-render, and a 1 GB body exceeds
  // the platform's request ceiling, so both are clamped to something usable.
  assert.equal(tiny.signedUrlTtlSeconds, 60);
  assert.equal(tiny.maxFileBytes, STORAGE_MAX_FILE_BYTES_CAP);
  assert.equal(tiny.quotaFiles, 500);
  assert.equal(tiny.quotaBytes, 1024 * 1024 * 1024);

  const huge = parseStorageConfig({
    ...COMPLETE,
    STORAGE_SIGNED_URL_TTL_SECONDS: "999999",
    STORAGE_QUOTA_FILES: "5000",
  });
  assert.equal(huge.signedUrlTtlSeconds, 3600);
  assert.equal(huge.quotaFiles, 5000);
});
