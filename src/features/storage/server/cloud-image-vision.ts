import "server-only";
import { AiError } from "@/features/ai/errors";
import { getObject } from "@/features/storage/server/bucket-client";
import { getOwnedFiles } from "@/features/storage/server/prisma-file-repository";

/**
 * Cloud-storage images → the data URLs the provider protocols already speak.
 *
 * This is what lets a turn carry `imageIds` instead of megabytes of base64: the
 * composer uploads once, and every later send costs a few hundred bytes on the
 * wire and one bucket read here.
 *
 * Two rules, both about not lying to the user:
 *  - an id that is foreign, deleted or swept answers exactly like one that
 *    never existed, because "not yours" and "not here" are the same fact;
 *  - the failure names re-attaching, because the file is genuinely gone and no
 *    retry will bring it back.
 */

/** One screenshot may not exceed this; a downscaled one is far smaller. */
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
/** Four screenshots per turn, matching the picker's cap. */
export const MAX_CLOUD_IMAGES = 4;
const MAX_TOTAL_BYTES = 6 * 1024 * 1024;

const BASE64 = "base64";

function unavailable(): AiError {
  return new AiError(
    "AI_IMAGE_UNAVAILABLE",
    "One of those images is no longer in cloud storage. Attach it again.",
    400,
    undefined,
    "none",
  );
}

export async function resolveImageIds(userId: string, ids: readonly string[]): Promise<string[]> {
  if (!ids.length) return [];

  const records = await getOwnedFiles(userId, ids);
  const byId = new Map(records.map((record) => [record.id, record]));

  // Every id must resolve, in the order the user seated them.
  const ordered = ids.map((id) => byId.get(id));
  if (ordered.some((record) => !record)) throw unavailable();
  if (ordered.some((record) => record!.kind !== "image")) throw unavailable();

  let total = 0;
  const urls: string[] = [];
  for (const record of ordered) {
    if (!record) throw unavailable();
    if (record.byteSize > MAX_IMAGE_BYTES) throw unavailable();
    total += record.byteSize;
    if (total > MAX_TOTAL_BYTES) throw unavailable();

    let bytes: Uint8Array;
    try {
      bytes = await getObject(record.objectKey);
    } catch {
      // A 404 (swept) and an outage are both "this turn cannot include it".
      throw unavailable();
    }
    urls.push(`data:${record.contentType};${BASE64},${Buffer.from(bytes).toString(BASE64)}`);
  }
  return urls;
}
