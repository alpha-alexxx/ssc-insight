import assert from "node:assert/strict";
import { test } from "node:test";
import {
  parseStorageConfig,
  storageImageHost,
  storageTarget,
  type StorageConfig,
} from "../src/lib/storage/config-core";

/**
 * `next/image` can only optimize a remote image whose host is allow-listed, and
 * the host a thumbnail actually comes from is NOT always the storage endpoint:
 * virtual-hosted addressing puts the bucket in front of it. `next.config` reads
 * this one function, so these cases pin the exact host shape it will write into
 * `images.remotePatterns` — including the private-network flag, which decides
 * whether `dangerouslyAllowLocalIP` is switched on.
 */

const base = {
  STORAGE_ENDPOINT: "s3.us-west-004.backblazeb2.com",
  STORAGE_REGION: "us-west-004",
  STORAGE_BUCKET: "ssc-library",
  STORAGE_KEY_ID: "key-id",
  STORAGE_APPLICATION_KEY: "application-key",
};

function configOf(env: Record<string, string | undefined>): StorageConfig {
  return parseStorageConfig(env);
}

test("an unconfigured deployment allows no image host at all", () => {
  const config = configOf({});
  assert.equal(config.enabled, false);
  assert.equal(storageImageHost(config), null);
});

test("a disabled deployment allows no image host, even with every variable set", () => {
  const config = configOf({ ...base, STORAGE_DISABLED: "true" });
  assert.equal(config.enabled, false);
  assert.equal(storageImageHost(config), null);
});

test("virtual-hosted addressing puts the bucket in front of the endpoint host", () => {
  const config = configOf(base);
  const host = storageImageHost(config);
  assert.deepEqual(host, {
    protocol: "https",
    hostname: "ssc-library.s3.us-west-004.backblazeb2.com",
    port: undefined,
    local: false,
  });
  // The pattern must agree with where a signed URL actually points.
  assert.equal(
    storageTarget(config, "v1/abc/file.png").host,
    "ssc-library.s3.us-west-004.backblazeb2.com",
  );
});

test("path-style addressing keeps the bucket in the path and the endpoint as the host", () => {
  const host = storageImageHost(
    configOf({ ...base, STORAGE_PATH_STYLE: "true" }),
  );
  assert.deepEqual(host, {
    protocol: "https",
    hostname: "s3.us-west-004.backblazeb2.com",
    port: undefined,
    local: false,
  });
});

test("a local MinIO endpoint is marked local, and its port is split out", () => {
  const host = storageImageHost(
    configOf({
      ...base,
      STORAGE_ENDPOINT: "http://localhost:9000",
      STORAGE_PATH_STYLE: "true",
    }),
  );
  assert.deepEqual(host, {
    protocol: "http",
    hostname: "localhost",
    port: 9000,
    local: true,
  });
});

test("a private IPv4 endpoint is local; a public one is not", () => {
  // Virtual-hosted addressing puts the bucket in FRONT of the endpoint, and
  // `10.1.2.3` cannot carry a prefix in front of it — so a bare private IP is
  // only a real endpoint under path-style addressing, which is what MinIO uses.
  const local = storageImageHost(
    configOf({
      ...base,
      STORAGE_ENDPOINT: "http://10.1.2.3:9000",
      STORAGE_PATH_STYLE: "true",
    }),
  );
  assert.equal(local?.local, true);
  assert.equal(local?.hostname, "10.1.2.3");
  const pub = storageImageHost(
    configOf({
      ...base,
      STORAGE_ENDPOINT: "https://203.0.113.9",
      STORAGE_PATH_STYLE: "true",
    }),
  );
  assert.equal(pub?.local, false);
});

test("the default ports are dropped rather than written into the pattern", () => {
  const host = storageImageHost(
    configOf({ ...base, STORAGE_ENDPOINT: "https://storage.example.com:443" }),
  );
  assert.equal(host?.port, undefined);
  assert.equal(host?.hostname, "ssc-library.storage.example.com");
});
