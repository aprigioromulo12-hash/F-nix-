import crypto from 'node:crypto';

export interface SessionPayload {
  jti: string;
  keyId: string;
  label: string;
  role: 'owner' | 'member';
  exp: number;
}

export function hashSecret(plain: string, providedSalt?: string): string {
  const salt = providedSalt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(plain: string, storedHash: string): boolean {
  if (!plain || !storedHash || !storedHash.includes(':')) return false;
  const [salt, expectedHex] = storedHash.split(':');
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(plain, salt, 32);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function timingSafeEqualText(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateAccessKey(): string {
  const raw = crypto.randomBytes(12).toString('hex').toUpperCase();
  return `FNX-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}-${raw.slice(12, 16)}`;
}

export function buildKeyHint(key: string): string {
  const clean = key.trim();
  if (clean.length <= 8) return '••••';
  const prefix = clean.slice(0, 4).replace(/-+$/, '');
  return `${prefix}-••••-${clean.slice(-4)}`;
}

export function parseEnvAccessKeys(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter((k) => k.length >= 4);
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

export function createSessionToken(
  secret: Buffer,
  payload: Omit<SessionPayload, 'jti'> & { jti?: string }
): string {
  const bodyObj: SessionPayload = {
    jti: payload.jti || crypto.randomBytes(12).toString('hex'),
    keyId: payload.keyId,
    label: payload.label,
    role: payload.role,
    exp: payload.exp,
  };
  const header = toBase64Url(JSON.stringify({ alg: 'HS256', typ: 'NOCT' }));
  const body = toBase64Url(JSON.stringify(bodyObj));
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest();
  return `${header}.${body}.${toBase64Url(sig)}`;
}

export function verifySessionToken(
  secret: Buffer,
  token: string,
  nowMs: number = Date.now()
): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sigPart] = parts;
  if (!header || !body || !sigPart) return null;

  try {
    const expectedSig = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest();
    const providedSig = fromBase64Url(sigPart);
    if (expectedSig.length !== providedSig.length) return null;
    if (!crypto.timingSafeEqual(expectedSig, providedSig)) return null;

    const decoded = JSON.parse(fromBase64Url(body).toString('utf8')) as SessionPayload;
    if (
      !decoded ||
      typeof decoded.keyId !== 'string' ||
      typeof decoded.jti !== 'string' ||
      typeof decoded.exp !== 'number'
    ) {
      return null;
    }
    if (decoded.exp <= nowMs) return null;
    return decoded;
  } catch {
    return null;
  }
}

export interface RateLimiter {
  check(ip: string): { allowed: boolean; retryAfterSeconds: number };
  reset(ip: string): void;
}

export function createRateLimiter(maxAttempts = 10, windowMs = 5 * 60 * 1000): RateLimiter {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return {
    check(ip: string) {
      const key = ip || 'unknown';
      const now = Date.now();
      const entry = buckets.get(key);
      if (!entry || now >= entry.resetAt) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfterSeconds: 0 };
      }
      if (entry.count >= maxAttempts) {
        return {
          allowed: false,
          retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
        };
      }
      entry.count += 1;
      return { allowed: true, retryAfterSeconds: 0 };
    },
    reset(ip: string) {
      buckets.delete(ip || 'unknown');
    },
  };
}
