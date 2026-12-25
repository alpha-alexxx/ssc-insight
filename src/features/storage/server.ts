import "server-only";

/**
 * Public server boundary for the storage capability.
 *
 * Routes and other features use this entry instead of reaching into
 * `features/storage/server/*`. Persistence stays split between file, folder,
 * and share repositories so each adapter owns one aggregate.
 */
export * from "./server/bucket-client";
export * from "./server/cloud-image-vision";
export * from "./server/chat-document-reader";
export * from "./server/file-listing";
export * from "./server/file-upload";
export * from "./server/file-view-mapper";
export * from "./server/presign-intents";
export * from "./server/prisma-file-repository";
export * from "./server/prisma-folder-repository";
export * from "./server/share-repository";
export * from "./server/storage-config";
export * from "./server/storage-status";
export * from "./server/storage-sweep";
