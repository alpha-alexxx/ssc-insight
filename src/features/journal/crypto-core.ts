import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
export type JournalKeyRing = { active: string; keys: Record<string, string> };
export class JournalCryptoError extends Error {
  constructor() {
    super("Journal encryption is unavailable. Your saved data has not been changed.");
    this.name = "JournalCryptoError";
  }
}
export function parseJournalKeyRing(raw: string | undefined): JournalKeyRing {
  try {
    const ring = JSON.parse(raw ?? "") as JournalKeyRing;
    if (
      !ring ||
      typeof ring.active !== "string" ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(ring.active) ||
      !ring.keys ||
      !ring.keys[ring.active]
    )
      throw new Error();
    const entries = Object.entries(ring.keys);
    if (
      !entries.length ||
      entries.length > 32 ||
      entries.some(
        ([id, k]) =>
          !/^[a-zA-Z0-9_-]{1,40}$/.test(id) || typeof k !== "string" || !/^[a-f0-9]{64}$/i.test(k),
      )
    )
      throw new Error();
    return ring;
  } catch {
    throw new JournalCryptoError();
  }
}
function key(ring: JournalKeyRing, id: string, owner: string, purpose: string) {
  const master = ring.keys[id];
  if (!master) throw new JournalCryptoError();
  return Buffer.from(
    hkdfSync(
      "sha256",
      Buffer.from(master, "hex"),
      "ssc-insight:journal:v1",
      JSON.stringify([owner, purpose]),
      32,
    ),
  );
}
export function encryptJournal(
  text: string,
  ring: JournalKeyRing,
  owner: string,
  purpose: string,
  binding: string,
): string {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(ring, ring.active, owner, purpose), iv);
  cipher.setAAD(Buffer.from(JSON.stringify(["v1", ring.active, owner, purpose, binding])));
  const data = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return [
    "v1",
    ring.active,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    data.toString("base64url"),
  ].join(".");
}
export function decryptJournal(
  envelope: string,
  ring: JournalKeyRing,
  owner: string,
  purpose: string,
  binding: string,
): string {
  try {
    const [v, id, ivText, tagText, data, extra] = envelope.split(".");
    if (v !== "v1" || !id || !ivText || !tagText || data === undefined || extra !== undefined)
      throw new Error();
    const iv = Buffer.from(ivText, "base64url"),
      tag = Buffer.from(tagText, "base64url");
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const decipher = createDecipheriv("aes-256-gcm", key(ring, id, owner, purpose), iv);
    decipher.setAAD(Buffer.from(JSON.stringify([v, id, owner, purpose, binding])));
    decipher.setAuthTag(tag);
    return Buffer.concat([
      decipher.update(Buffer.from(data, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    throw new JournalCryptoError();
  }
}
