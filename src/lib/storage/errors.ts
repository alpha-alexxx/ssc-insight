/**
 * Storage failures as app errors, so `apiError` can answer them in the house
 * envelope instead of letting them fall through to the database mapping (a
 * bucket timeout is not a database failure and must never say so).
 *
 * `status` follows the same discipline as the rest of the API: 503 when the
 * deployment cannot reach its storage, 4xx when the user can act on it.
 */
export type StorageErrorCode =
  | "STORAGE_UNCONFIGURED"
  | "STORAGE_UNAVAILABLE"
  | "STORAGE_FILE_TOO_LARGE"
  | "STORAGE_UNSUPPORTED_TYPE"
  | "STORAGE_QUOTA_FILES"
  | "STORAGE_QUOTA_BYTES"
  | "STORAGE_NOT_FOUND"
  /** A folder id that is not this account's, or that has been trashed. */
  | "STORAGE_FOLDER_NOT_FOUND";

export class StorageError extends Error {
  constructor(
    public code: StorageErrorCode,
    message: string,
    public status: number,
  ) {
    super(message);
    this.name = "StorageError";
  }
}
