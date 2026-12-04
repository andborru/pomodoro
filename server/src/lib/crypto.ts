import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** sha256 som hex – brukes for engangskoder og sesjons-tokens. */
export function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

/** Kryptografisk tilfeldig 6-sifret engangskode (000000–999999). */
export function generateLoginCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, '0');
}

/** Kryptografisk tilfeldig sesjons-token (base64url, 256 bit). */
export function generateSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

/**
 * Konstant-tid-sammenligning av to hex-hasher. Uten touching av rå verdier:
 * like lange hasher er alltid trygge å sammenligne direkte.
 */
export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
  } catch {
    return false;
  }
}
