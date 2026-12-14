export const maxBytes = 40 * 1024 * 1024;
const encoder = new TextEncoder();
function encode(bytes: Uint8Array) {
  let result = "";
  for (let i = 0; i < bytes.length; i += 16384)
    result += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(result);
}
function decode(value: unknown) {
  if (typeof value !== "string") throw Error("Invalid backup.");
  return Uint8Array.from(atob(value), (c) => c.charCodeAt(0));
}
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!password || password.length > 1024)
    throw Error("Enter your backup password.");
  const material = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: 600000, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function serialize(data: unknown, password?: string) {
  const json = JSON.stringify(data);
  if (encoder.encode(json).length > maxBytes)
    throw Error("Backup exceeds the 40 MiB data limit.");
  if (password === undefined) return json;
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(password, salt),
    encoder.encode(json),
  );
  return JSON.stringify({
    encrypted: "job-lens-v1",
    salt: encode(salt),
    iv: encode(iv),
    data: encode(new Uint8Array(ciphertext)),
  });
}
export async function deserialize(
  text: string,
  password: string,
): Promise<unknown> {
  const envelope = JSON.parse(text);
  if (envelope?.encrypted === undefined) return envelope;
  if (envelope.encrypted !== "job-lens-v1")
    throw Error("Unsupported encryption version.");
  try {
    const salt = decode(envelope.salt),
      iv = decode(envelope.iv),
      bytes = decode(envelope.data);
    if (salt.length !== 16 || iv.length !== 12 || bytes.length > maxBytes + 16)
      throw Error();
    const clear = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      await key(password, salt),
      bytes,
    );
    return JSON.parse(new TextDecoder().decode(clear));
  } catch {
    throw Error("Incorrect password or damaged backup.");
  }
}
