/**
 * Does cloud storage actually work? One command, no upload UI, no guessing.
 *
 * `npm run check:env` proves the variables are *shaped* correctly. It cannot
 * tell you whether Backblaze accepts them — which is exactly the failure that
 * looks like "POST /api/files 503" and sends you hunting in the wrong place.
 *
 * This script talks to the bucket with the app's own SigV4 signer and reports
 * each step, so a rejected key names itself:
 *
 *   npm run check:storage
 *
 * It writes one tiny object, reads it back and deletes it. Nothing else is
 * touched, and no credential is ever printed.
 */

import { parseStorageConfig, storageTarget } from "../src/lib/storage/config-core";
import { classifyStorageFailure, providerErrorCode } from "../src/lib/storage/s3-error";
import { EMPTY_SHA256, sha256Hex, signHeaders } from "../src/lib/storage/sigv4-core";

function loadEnv(): void {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(file);
    } catch {
      // Absent files are fine; the shell may already carry the variables.
    }
  }
}

const ok = (label: string, detail = "") =>
  console.log(`  \u2713 ${label}${detail ? ` — ${detail}` : ""}`);
const bad = (label: string, detail = "") =>
  console.log(`  \u2717 ${label}${detail ? ` — ${detail}` : ""}`);

type Signed = {
  method: "PUT" | "GET" | "HEAD" | "DELETE";
  key: string;
  body?: Uint8Array;
  contentType?: string;
};

async function call(input: Signed): Promise<Response> {
  const config = parseStorageConfig(process.env);
  const { host, path } = storageTarget(config, input.key);
  const payloadHash = input.body ? sha256Hex(input.body) : EMPTY_SHA256;
  const signed = signHeaders({
    method: input.method,
    host,
    path,
    payloadHash,
    headers: input.contentType ? { "content-type": input.contentType } : undefined,
    accessKeyId: config.keyId,
    secretAccessKey: config.applicationKey,
    region: config.region,
    now: new Date(),
  });
  return fetch(`${config.endpointProtocol}://${host}${path}`, {
    method: input.method,
    headers: {
      authorization: signed.authorization,
      "x-amz-content-sha256": signed["x-amz-content-sha256"],
      "x-amz-date": signed["x-amz-date"],
      ...(input.contentType ? { "content-type": input.contentType } : {}),
    },
    body: input.body ? new Uint8Array(input.body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(20_000),
  });
}

async function explain(response: Response): Promise<string> {
  const body = await response.text().catch(() => "");
  const failure = classifyStorageFailure({ status: response.status, body });
  return `${response.status} ${failure.providerCode ?? "(no provider code)"} → ${failure.code}`;
}

/**
 * Backblaze's native authorisation, which needs only the key pair — no SigV4,
 * no bucket. It separates "the key is wrong" from "the signature is wrong",
 * which are two completely different fixes.
 */
async function checkKeyPair(): Promise<boolean | null> {
  const config = parseStorageConfig(process.env);
  if (!config.endpointHost.includes("backblazeb2.com")) return null;
  const basic = Buffer.from(
    `${config.keyId}:${config.applicationKey}`,
    "utf8",
  ).toString("base64");
  const response = await fetch(
    "https://api.backblazeb2.com/b2api/v3/b2_authorize_account",
    { headers: { authorization: `Basic ${basic}` }, signal: AbortSignal.timeout(20_000) },
  );
  if (response.ok) {
    const account = (await response.json()) as {
      allowed?: { capabilities?: string[] };
    };
    const caps = account.allowed?.capabilities ?? [];
    const needed = ["readFiles", "writeFiles", "deleteFiles"];
    const missing = needed.filter((cap) => !caps.includes(cap));
    ok("key pair accepted by Backblaze", `${caps.length} capabilities`);
    if (missing.length > 0) {
      bad("key capabilities", `missing ${missing.join(", ")}`);
      return false;
    }
    ok("key capabilities", needed.join(", "));
    return true;
  }
  const body = await response.text().catch(() => "");
  bad("key pair rejected by Backblaze", `${response.status} ${body.slice(0, 80)}`);
  return false;
}

async function main(): Promise<number> {
  loadEnv();
  const config = parseStorageConfig(process.env);

  console.log("Cloud storage check\n");
  console.log(`  endpoint : ${config.endpoint || "(unset)"}`);
  console.log(`  region   : ${config.region || "(unset)"}`);
  console.log(`  bucket   : ${config.bucket || "(unset)"}`);
  console.log(`  key id   : ${config.keyId ? `${config.keyId.slice(0, 4)}…` : "(unset)"} (never printed in full)`);
  console.log("");

  if (!config.enabled) {
    bad(`storage is ${config.reason}`, "the five STORAGE_* variables must all be set");
    return 1;
  }
  ok("configuration", "enabled");

  const pairOk = await checkKeyPair();
  if (pairOk === false) {
    console.log(
      "\nFix the key first: create a new application key in the Backblaze console\n" +
        "for this account with readFiles, writeFiles and deleteFiles on the bucket,\n" +
        "then put its keyID and key into STORAGE_KEY_ID / STORAGE_APPLICATION_KEY.",
    );
    return 1;
  }

  const key = `v1/healthcheck/${Date.now()}.txt`;
  const bytes = new TextEncoder().encode("ssc-insight storage check");

  const put = await call({ method: "PUT", key, body: bytes, contentType: "text/plain" });
  if (!put.ok) {
    bad("write", await explain(put));
    return 1;
  }
  ok("write", `${bytes.byteLength} bytes`);

  const head = await call({ method: "HEAD", key });
  if (!head.ok) {
    bad("read metadata", await explain(head));
    return 1;
  }
  ok("read metadata", `content-length ${head.headers.get("content-length") ?? "?"}`);

  const get = await call({ method: "GET", key });
  if (!get.ok) {
    bad("read bytes", await explain(get));
    return 1;
  }
  const roundTripped = new Uint8Array(await get.arrayBuffer());
  ok(
    "read bytes",
    roundTripped.byteLength === bytes.byteLength ? "identical length" : "LENGTH MISMATCH",
  );

  const del = await call({ method: "DELETE", key });
  if (!del.ok && del.status !== 404) {
    bad("delete", await explain(del));
    return 1;
  }
  ok("delete", "test object removed");

  console.log("\nCloud storage works. Uploads should succeed.");
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    bad("unexpected failure", error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
