"use client";

import {
  MAX_CHAT_DOCUMENT_BYTES,
  uploadMimeType,
  isChatAttachment,
  isReadableChatDocument,
} from "@/features/storage/chat-attachment-policy";
import { documentAcceptanceError, MAX_IMAGE_BYTES } from "@/features/ai/attachments";

const CANONICAL_IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

export const IMAGE_MAX_EDGE = 1568;
export const IMAGE_QUALITY = 0.82;
export const MAX_ATTACHED_IMAGES = 2;
const IMAGE_MAX_PIXELS = 40_000_000;

export function isImageFile(file: File | Blob): boolean {
  return file instanceof File && isChatAttachment(file.name, file.type || "image/");
}

type RasterSource = ImageBitmap | HTMLImageElement;

/** Decode untrusted markup into pixels. A stored, provider-readable image can
 * keep its original bytes only after it has also passed this decode gate. */
async function rasterise(file: Blob, originalName?: string) {
  let objectUrl: string | undefined;
  let bitmap: ImageBitmap | undefined;
  let source: RasterSource | undefined;
  try {
    try {
      bitmap = await createImageBitmap(file);
      source = bitmap;
    } catch {
      objectUrl = URL.createObjectURL(file);
      const image = new Image();
      image.src = objectUrl;
      await image.decode();
      source = image;
    }
    const width = source instanceof HTMLImageElement ? source.naturalWidth : source.width;
    const height = source instanceof HTMLImageElement ? source.naturalHeight : source.height;
    if (!width || !height || width * height > IMAGE_MAX_PIXELS) throw new Error("image dimensions");
    const scale = Math.min(1, IMAGE_MAX_EDGE / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("canvas unavailable");
    // Transparency is deliberately flattened for the provider's JPEG fallback.
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    let blob: Blob | null = null;
    for (const quality of [IMAGE_QUALITY, 0.68, 0.52, 0.38]) {
      blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", quality),
      );
      if (blob && blob.size <= MAX_IMAGE_BYTES) break;
    }
    if (!blob || blob.size > MAX_IMAGE_BYTES) throw new Error("image too large");
    const buffer = await blob.arrayBuffer();
    const binary = Array.from(new Uint8Array(buffer), (byte) => String.fromCharCode(byte)).join("");
    const name = originalName?.replace(/\.[^.]+$/, "") + ".jpg";
    return {
      dataUrl: `data:image/jpeg;base64,${btoa(binary)}`,
      file: new File([blob], name || "Screenshot.jpg", { type: "image/jpeg" }),
    };
  } finally {
    bitmap?.close();
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}

export async function downscaleToDataUrl(file: Blob): Promise<string | null> {
  if (!isImageFile(file)) return null;
  try {
    return (await rasterise(file)).dataUrl;
  } catch {
    return null;
  }
}

/** Never turn a document into a fake image. Cloud-document bytes go through
 * the authenticated server reader; only decoded images become provider parts. */
export async function prepareAttachment(file: File, contentUrl?: string) {
  const type = uploadMimeType(file.name, file.type);
  const acceptanceError = documentAcceptanceError({ name: file.name, type, size: file.size });
  if (acceptanceError) throw new Error(acceptanceError);
  if (isReadableChatDocument(file.name)) {
    if (contentUrl)
      throw new Error(
        "Use the owned cloud document id instead of downloading its text in the browser.",
      );
    return {
      name: file.name,
      type,
      size: file.size,
      image: undefined,
      file: new File([file], file.name, { type }),
      previewUrl: undefined,
    };
  }
  try {
    const response = contentUrl ? await fetch(contentUrl) : undefined;
    if (response && !response.ok) throw new Error("unavailable");
    const source = response ? await response.blob() : file;
    if (source.size > MAX_CHAT_DOCUMENT_BYTES) throw new Error("too large");
    const image = await rasterise(source, file.name);
    const mime = source.type || type;
    const original = new File([source], file.name, { type: mime });
    // Preserve only the original byte formats the provider reader accepts.
    // Animated/raster alternatives and vector files become static JPEG frames.
    const keepOriginal =
      CANONICAL_IMAGE_TYPES.has(uploadMimeType(file.name, mime)) && source.size <= MAX_IMAGE_BYTES;
    const result = keepOriginal ? original : image.file;
    return {
      name: result.name,
      type: result.type,
      size: result.size,
      image: image.dataUrl,
      file: result,
      previewUrl: image.dataUrl,
    };
  } catch {
    throw new Error(
      `${file.name} could not be read as an image. It may be unavailable or have invalid dimensions.`,
    );
  }
}

export async function prepareImages(
  files: Iterable<File | Blob>,
  existingCount = 0,
  maximum = MAX_ATTACHED_IMAGES,
) {
  const accepted: string[] = [];
  for (const file of files) {
    if (accepted.length >= Math.max(0, maximum - existingCount)) break;
    if (!isImageFile(file)) throw new Error("Choose a readable image, not a document or archive.");
    const image = await downscaleToDataUrl(file);
    if (!image)
      throw new Error(
        `${file instanceof File ? file.name : "Image"} could not be read as an image.`,
      );
    accepted.push(image);
  }
  return accepted;
}
