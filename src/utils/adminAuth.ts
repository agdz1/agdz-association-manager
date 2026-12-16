/**
 * Offline-first cryptographic helpers for local Admin authentication.
 * Uses Web Crypto API PBKDF2-SHA256 with random 128-bit salts (no hardcoded credentials).
 */

const PBKDF2_ITERATIONS = 120_000;
const SALT_BYTES = 16;
const KEY_BITS = 256;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.trim();
  if (clean.length % 2 !== 0 || !/^[0-9a-fA-F]*$/.test(clean)) {
    return new Uint8Array(0);
  }
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

function constantTimeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length || a.length === 0) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function generateSaltHex(): string {
  const salt = new Uint8Array(SALT_BYTES);
  crypto.getRandomValues(salt);
  return bytesToHex(salt);
}

export async function derivePasswordHashHex(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder();
  const salt = hexToBytes(saltHex);
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt as BufferSource,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    KEY_BITS
  );
  return bytesToHex(new Uint8Array(derived));
}

export async function createPasswordCredential(
  password: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltHex = generateSaltHex();
  const hashHex = await derivePasswordHashHex(password, saltHex);
  return { hashHex, saltHex };
}

export async function verifyPasswordCredential(
  password: string,
  expectedHashHex: string,
  saltHex: string
): Promise<boolean> {
  if (!password || !expectedHashHex || !saltHex) return false;
  const computed = await derivePasswordHashHex(password, saltHex);
  return constantTimeEqualHex(computed, expectedHashHex);
}
