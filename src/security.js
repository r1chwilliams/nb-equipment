// Passwords, phone codes and random values.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Refused } from './refused.js';

export const token = () => randomBytes(32).toString('hex');
export const sha256 = text => createHash('sha256').update(text).digest('hex');
export const sign = (key, text) => createHmac('sha256', key).update(text).digest('hex');
export const same = (a, b) => timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());

/* ---------- Passwords ---------- */

const COST = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const stretch = (password, salt) => new Promise((resolve, reject) =>
  scrypt(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, COST, (error, key) => (error ? reject(error) : resolve(key.toString('hex')))));

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: await stretch(password, salt) };
}

export const passwordMatches = async (password, { salt, hash }) => same(await stretch(password, salt), hash);

export function checkNewPassword(password) {
  if (typeof password !== 'string' || password.length < 12) throw new Refused('Use a password of at least 12 characters.');
  if (password.length > 200) throw new Refused('Use a password of 200 characters or fewer.');
  if (new Set(password).size < 5) throw new Refused('That password is too easy to guess.');
  return password;
}

/* ---------- Phone codes (TOTP, RFC 6238) ---------- */

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => Array.from(randomBytes(32), byte => BASE32[byte & 31]).join('');

function phoneCode(secret, step) {
  const bits = Array.from(secret, c => BASE32.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const time = Buffer.alloc(8);
  time.writeBigUInt64BE(BigInt(step));
  const hash = createHmac('sha1', key).update(time).digest();
  const number = hash.readUInt32BE(hash[19] & 15) & 0x7fffffff;
  return String(number % 1000000).padStart(6, '0');
}

/** The time step a code belongs to, or null. A code is good once, and for about 30 seconds either side. */
export function matchPhoneCode(secret, code, lastStep = 0) {
  const now = Math.floor(Date.now() / 30000);
  return [now, now - 1, now + 1].find(step => step > lastStep && same(phoneCode(secret, step), code)) ?? null;
}

/* ---------- Recovery codes ---------- */

export const tidyCode = code => (typeof code === 'string' ? code.slice(0, 100).replace(/[\s-]+/g, '').toUpperCase() : '');

/** Codes to show once, and the hashes to keep. */
export function newRecoveryCodes() {
  const codes = Array.from({ length: 8 }, () => newSecret().slice(0, 16).match(/.{4}/g).join('-'));
  return { codes, hashes: codes.map(c => sha256(tidyCode(c))) };
}
