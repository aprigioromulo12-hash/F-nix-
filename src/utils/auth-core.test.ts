import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  hashSecret,
  verifySecret,
  generateAccessKey,
  buildKeyHint,
  parseEnvAccessKeys,
  createSessionToken,
  verifySessionToken,
  createRateLimiter,
} from './auth-core';

test('hashSecret and verifySecret work securely with scrypt', () => {
  const hash = hashSecret('minha-senha-forte');
  assert.ok(hash.includes(':'));
  assert.equal(verifySecret('minha-senha-forte', hash), true);
  assert.equal(verifySecret('errada', hash), false);
  assert.equal(verifySecret('', hash), false);
  assert.equal(verifySecret('minha-senha-forte', 'badformat'), false);
});

test('generateAccessKey produces unique FNX keys and masks properly', () => {
  const k1 = generateAccessKey();
  const k2 = generateAccessKey();
  assert.match(k1, /^FNX-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
  assert.notEqual(k1, k2);
  const hint = buildKeyHint(k1);
  assert.ok(hint.includes('••••'));
  assert.ok(!hint.includes(k1.slice(4, 14)));
});

test('parseEnvAccessKeys splits and filters empty/short entries', () => {
  const keys = parseEnvAccessKeys(' K1234 , , abc , FNX-9999 ');
  assert.deepEqual(keys, ['K1234', 'FNX-9999']);
});

test('createSessionToken and verifySessionToken enforce signature and expiry', () => {
  const secret = crypto.randomBytes(32);
  const now = Date.now();
  const token = createSessionToken(secret, {
    keyId: 'k1',
    label: 'Dono',
    role: 'owner',
    exp: now + 60_000,
  });

  const ok = verifySessionToken(secret, token, now);
  assert.ok(ok);
  assert.equal(ok?.keyId, 'k1');
  assert.equal(ok?.role, 'owner');

  const expired = verifySessionToken(secret, token, now + 120_000);
  assert.equal(expired, null);

  const wrongSecret = verifySessionToken(crypto.randomBytes(32), token, now);
  assert.equal(wrongSecret, null);

  const tampered = `${token.slice(0, -2)}AA`;
  assert.equal(verifySessionToken(secret, tampered, now), null);
});

test('createRateLimiter blocks after maxAttempts', () => {
  const limiter = createRateLimiter(2, 60_000);
  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, true);
  assert.equal(limiter.check('1.2.3.4').allowed, false);
  limiter.reset('1.2.3.4');
  assert.equal(limiter.check('1.2.3.4').allowed, true);
});
