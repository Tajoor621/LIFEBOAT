import type { ClassId, CoverageLevel, StagedFile } from "./classes";

export const KDF_ITERATIONS = 600_000;
const MAGIC = new TextEncoder().encode("ASHORE1\0");
const text = new TextEncoder();

export type ManifestFile = {
  id: string;
  name: string;
  mime: string;
  size: number;
  classId: ClassId;
  coverage: CoverageLevel;
  sha256: string;
  iv: string;
  offset: number;
  length: number;
};

export type Manifest = {
  id: string;
  label: string;
  created: number;
  origin: "files" | "sample";
  files: ManifestFile[];
};

export type OpenedKit = {
  manifest: Manifest;
  contentKey: CryptoKey;
  payload: Uint8Array;
};

export class KitError extends Error {}

function concat(parts: Uint8Array[]) {
  const size = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function u32(value: number) {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
}

function readU32(bytes: Uint8Array, offset: number) {
  return new DataView(bytes.buffer, bytes.byteOffset + offset, 4).getUint32(0);
}

export function toHex(bytes: Uint8Array) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string) {
  if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex)) throw new KitError("Recovery code is not valid.");
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i += 1) out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function bytesOf(view: ArrayBuffer) {
  return new Uint8Array(view);
}

async function sha256(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return toHex(bytesOf(digest));
}

function b64(bytes: Uint8Array) {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

function fromB64(value: string) {
  const raw = atob(value);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

async function aesEncrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array, aad: Uint8Array) {
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv as BufferSource, additionalData: aad as BufferSource },
    key,
    data as BufferSource,
  );
  return bytesOf(sealed);
}

async function aesDecrypt(key: CryptoKey, iv: Uint8Array, data: Uint8Array, aad: Uint8Array) {
  try {
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: iv as BufferSource, additionalData: aad as BufferSource },
      key,
      data as BufferSource,
    );
    return bytesOf(plain);
  } catch {
    throw new KitError("That key did not open this kit.");
  }
}

async function passphraseKey(passphrase: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey("raw", text.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: salt as BufferSource, iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

async function recoveryKey(secret: Uint8Array, salt: Uint8Array, usages: KeyUsage[]) {
  const base = await crypto.subtle.importKey("raw", secret as BufferSource, "HKDF", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: salt as BufferSource, info: text.encode("ashore-recovery-v1") },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

export function formatRecoveryCode(secret: Uint8Array, checksum: string) {
  const groups = toHex(secret)
    .toUpperCase()
    .match(/.{4}/g);
  if (!groups) throw new KitError("Could not format the recovery code.");
  return `AS1-${groups.join("-")}-${checksum.toUpperCase()}`;
}

export async function parseRecoveryCode(input: string) {
  const clean = input.trim().toUpperCase().replace(/\s+/g, "");
  const match = /^AS1-((?:[0-9A-F]{4}-){7}[0-9A-F]{4})-([0-9A-F]{8})$/.exec(clean);
  if (!match) throw new KitError("Recovery code should look like AS1-XXXX-…-XXXXXXXX.");
  const secret = fromHex(match[1].replace(/-/g, ""));
  const expect = match[2].toLowerCase();
  const digest = await sha256(secret);
  if (digest.slice(0, 8) !== expect) throw new KitError("Recovery code checksum does not match. Check the groups.");
  return secret;
}

function take(bytes: Uint8Array, cursor: { n: number }, length: number) {
  if (cursor.n + length > bytes.length) throw new KitError("This kit is incomplete or damaged.");
  const slice = bytes.slice(cursor.n, cursor.n + length);
  cursor.n += length;
  return slice;
}

export function readEnvelope(payload: Uint8Array) {
  if (payload.length < 8 || !MAGIC.every((byte, index) => payload[index] === byte)) {
    throw new KitError("Choose an Ashore kit (.ashore).");
  }
  const cursor = { n: 8 };
  const version = take(payload, cursor, 1)[0];
  if (version !== 1) throw new KitError("This kit version is not supported.");
  const iterations = readU32(payload, cursor.n);
  cursor.n += 4;
  if (iterations < 100_000 || iterations > 1_000_000) throw new KitError("Kit key settings are not allowed.");
  const salt = take(payload, cursor, 16);
  const passIv = take(payload, cursor, 12);
  const passLen = readU32(payload, cursor.n);
  cursor.n += 4;
  if (passLen < 16 || passLen > 256) throw new KitError("This kit is damaged.");
  const passCt = take(payload, cursor, passLen);
  const recIv = take(payload, cursor, 12);
  const recLen = readU32(payload, cursor.n);
  cursor.n += 4;
  if (recLen < 16 || recLen > 256) throw new KitError("This kit is damaged.");
  const recCt = take(payload, cursor, recLen);
  const checksum = take(payload, cursor, 4);
  const manIv = take(payload, cursor, 12);
  const manLen = readU32(payload, cursor.n);
  cursor.n += 4;
  if (manLen < 16 || manLen > 2_000_000) throw new KitError("Kit manifest is not a safe size.");
  const manCt = take(payload, cursor, manLen);
  const filesCt = payload.slice(cursor.n);
  return { iterations, salt, passIv, passCt, recIv, recCt, checksum, manIv, manCt, filesCt };
}

async function importContentKey(raw: Uint8Array) {
  if (raw.length !== 32) throw new KitError("That key did not open this kit.");
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

function parseManifest(bytes: Uint8Array, filesCt: Uint8Array): Manifest {
  let parsed: Manifest;
  try {
    parsed = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as Manifest;
  } catch {
    throw new KitError("Kit manifest could not be read.");
  }
  if (!parsed || typeof parsed.id !== "string" || !Array.isArray(parsed.files)) {
    throw new KitError("Kit manifest is not valid.");
  }
  let cursor = 0;
  for (const file of parsed.files) {
    if (file.offset !== cursor || file.length < 16 || cursor + file.length > filesCt.length) {
      throw new KitError("Kit file map does not match the sealed bytes.");
    }
    cursor += file.length;
  }
  if (cursor !== filesCt.length) throw new KitError("Kit file map does not match the sealed bytes.");
  return parsed;
}

export async function openKit(
  payload: Uint8Array,
  key: { type: "passphrase"; passphrase: string } | { type: "recovery"; secret: Uint8Array },
): Promise<OpenedKit> {
  if (!globalThis.crypto?.subtle) throw new KitError("Open Ashore in a browser with Web Crypto.");
  const env = readEnvelope(payload);
  const unwrapped =
    key.type === "passphrase"
      ? await aesDecrypt(
          await passphraseKey(key.passphrase, env.salt, env.iterations),
          env.passIv,
          env.passCt,
          text.encode("wrap-pass"),
        )
      : await aesDecrypt(await recoveryKey(key.secret, env.salt, ["decrypt"]), env.recIv, env.recCt, text.encode("wrap-recovery"));
  const contentKey = await importContentKey(unwrapped);
  const manifestBytes = await aesDecrypt(contentKey, env.manIv, env.manCt, text.encode("manifest"));
  const manifest = parseManifest(manifestBytes, env.filesCt);
  return { manifest, contentKey, payload };
}

export async function decryptFile(opened: OpenedKit, file: ManifestFile) {
  const env = readEnvelope(opened.payload);
  const slice = env.filesCt.slice(file.offset, file.offset + file.length);
  const plain = await aesDecrypt(opened.contentKey, fromB64(file.iv), slice, text.encode(`file:${file.id}`));
  if (plain.length !== file.size) throw new KitError(`“${file.name}” is the wrong size.`);
  const hash = await sha256(plain);
  if (hash !== file.sha256) throw new KitError(`“${file.name}” failed its integrity check.`);
  return plain;
}

export async function createKit(input: {
  label: string;
  passphrase: string;
  files: StagedFile[];
  coverage: Partial<Record<ClassId, CoverageLevel>>;
  onProgress?: (message: string) => void;
}) {
  if (!globalThis.crypto?.subtle) throw new KitError("Open Ashore in a browser with Web Crypto.");
  if (input.files.length === 0) throw new KitError("Add at least one file.");
  const progress = input.onProgress ?? (() => undefined);
  progress("Deriving a slow key on purpose…");
  const id = toHex(crypto.getRandomValues(new Uint8Array(8)));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const contentKey = await importContentKey(rawKey);
  const passKey = await passphraseKey(input.passphrase, salt, KDF_ITERATIONS);
  const secret = crypto.getRandomValues(new Uint8Array(16));
  const checksum = (await sha256(secret)).slice(0, 8);
  const recKey = await recoveryKey(secret, salt, ["encrypt"]);
  const passIv = crypto.getRandomValues(new Uint8Array(12));
  const recIv = crypto.getRandomValues(new Uint8Array(12));
  const passCt = await aesEncrypt(passKey, passIv, rawKey, text.encode("wrap-pass"));
  const recCt = await aesEncrypt(recKey, recIv, rawKey, text.encode("wrap-recovery"));
  rawKey.fill(0);

  const files: ManifestFile[] = [];
  const sealedParts: Uint8Array[] = [];
  let offset = 0;
  for (let index = 0; index < input.files.length; index += 1) {
    const file = input.files[index];
    progress(`Sealing ${index + 1} of ${input.files.length}…`);
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const sealed = await aesEncrypt(contentKey, iv, file.bytes, text.encode(`file:${file.id}`));
    files.push({
      id: file.id,
      name: file.name.split(/[/\\]/).pop() || "file",
      mime: file.mime || "application/octet-stream",
      size: file.bytes.length,
      classId: file.classId,
      coverage: input.coverage[file.classId] ?? "partial",
      sha256: await sha256(file.bytes),
      iv: b64(iv),
      offset,
      length: sealed.length,
    });
    sealedParts.push(sealed);
    offset += sealed.length;
  }
  const origin = input.files.every((file) => file.sample) ? "sample" : "files";
  const manifest: Manifest = {
    id,
    label: input.label.trim() || "Untitled kit",
    created: Date.now(),
    origin,
    files,
  };
  const manIv = crypto.getRandomValues(new Uint8Array(12));
  const manCt = await aesEncrypt(contentKey, manIv, text.encode(JSON.stringify(manifest)), text.encode("manifest"));
  const payload = concat([
    MAGIC,
    new Uint8Array([1]),
    u32(KDF_ITERATIONS),
    salt,
    passIv,
    u32(passCt.length),
    passCt,
    recIv,
    u32(recCt.length),
    recCt,
    fromHex(checksum),
    manIv,
    u32(manCt.length),
    manCt,
    concat(sealedParts),
  ]);

  progress("Reopening with the passphrase…");
  const byPass = await openKit(payload, { type: "passphrase", passphrase: input.passphrase });
  progress("Reopening with the recovery code…");
  const byCode = await openKit(payload, { type: "recovery", secret });
  if (byPass.manifest.files.length !== byCode.manifest.files.length) {
    throw new KitError("The two keys did not open the same kit.");
  }
  let matched = 0;
  for (let index = 0; index < byPass.manifest.files.length; index += 1) {
    const file = byPass.manifest.files[index];
    progress(`Checking ${index + 1} of ${byPass.manifest.files.length}…`);
    await decryptFile(byPass, file);
    await decryptFile(byCode, file);
    matched += 1;
  }
  const code = formatRecoveryCode(secret, checksum);
  return {
    payload,
    manifest,
    recoveryCode: code,
    matched,
    note: `Reopened ${matched} of ${matched} files with both keys. Hashes matched.`,
  };
}

export function safeDownloadName(name: string) {
  return name.replace(/[\\/\u0000-\u001f\u202a-\u202e]/g, "_").slice(0, 180) || "file";
}
