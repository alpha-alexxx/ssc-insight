import "server-only";
import { AiError } from "@/features/ai/errors";
import { getObject } from "@/features/storage/server/bucket-client";
import { getOwnedFiles } from "@/features/storage/server/prisma-file-repository";
import {
  MAX_CHAT_IMAGE_BYTES,
  MAX_CHAT_IMAGE_TOTAL_BYTES as MAX_TOTAL_BYTES,
  readChatImageMime,
} from "@/features/storage/chat-attachment-policy";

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
const MAX_IMAGE_BYTES = MAX_CHAT_IMAGE_BYTES;
/** Four screenshots per turn, matching the picker's cap. */
export const MAX_CLOUD_IMAGES = 4;

const BASE64 = "base64";
const canon = (mime: string) => mime.split(";", 1)[0].trim().toLowerCase();

function tooLarge(): AiError {
  return new AiError(
    "AI_INPUT_TOO_LARGE",
    "Images must be 2 MB or smaller, with no more than 6 MB in one message.",
    413,
    undefined,
    "none",
  );
}

function missing(): AiError {
  return new AiError("AI_IMAGE_UNAVAILABLE", "File not found", 404, undefined, "none");
}

function unavailable(): AiError {
  return new AiError(
    "AI_IMAGE_UNAVAILABLE",
    "One of those images could not be read. Attach it again.",
    400,
    undefined,
    "none",
  );
}

function invalid(): AiError {
  return new AiError(
    "AI_IMAGE_UNAVAILABLE",
    "Images must be valid PNG, JPEG or WebP files. Attach a readable image again.",
    422,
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
  if (ordered.some((record) => !record)) throw missing();
  if (ordered.some((record) => record!.kind !== "image")) throw missing();

  let total = 0;
  const urls: string[] = [];
  for (const record of ordered) {
    if (!record) throw unavailable();
    if (record.byteSize > MAX_IMAGE_BYTES) throw tooLarge();
    total += record.byteSize;
    if (total > MAX_TOTAL_BYTES) throw tooLarge();

    let bytes: Uint8Array;
    try {
      bytes = await getObject(record.objectKey);
    } catch {
      // A 404 (swept) and an outage are both "this turn cannot include it".
      throw unavailable();
    }
    const mime = readChatImageMime(bytes);
    if (!mime || canon(mime) !== canon(record.contentType) || bytes.length !== record.byteSize) {
      // A stored row is not proof that its object is still a provider-readable
      // image. Never turn an arbitrary cloud document into a data:image URL.
      if (
        bytes.length > MAX_IMAGE_BYTES ||
        total - record.byteSize + bytes.length > MAX_TOTAL_BYTES
      )
        throw tooLarge();
      throw invalid();
    }
    urls.push(`data:${mime};${BASE64},${Buffer.from(bytes).toString(BASE64)}`);
  }
  return urls;
}
