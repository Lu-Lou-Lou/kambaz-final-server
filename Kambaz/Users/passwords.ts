import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const key = await derive(password, salt, 64) as Buffer;
  return `scrypt:${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const encoded = /^scrypt:([a-f0-9]{32}):([a-f0-9]{128})$/.exec(stored);
  if (encoded) {
    const key = await derive(password, encoded[1], 64) as Buffer;
    return { valid: timingSafeEqual(key, Buffer.from(encoded[2], "hex")), legacy: false };
  }
  const input = Buffer.from(password);
  const expected = Buffer.from(stored);
  return {
    valid: input.length === expected.length && timingSafeEqual(input, expected),
    legacy: true,
  };
}
