import { Buffer } from 'buffer';
import { sha256, sha384, sha512 } from '@noble/hashes/sha2';
import { sha1 } from '@noble/hashes/sha1';
import { hmac } from '@noble/hashes/hmac';
import type { CHash } from '@noble/hashes/utils';

type Input = string | Uint8Array;

const HASHES: Record<string, CHash> = { sha256, sha384, sha512, sha1 };

function hashFor(algorithm: string): CHash {
  const hash = HASHES[algorithm.toLowerCase().replace('-', '')];
  if (!hash) throw new Error(`crypto: hash ${algorithm} is not available in the browser build`);
  return hash;
}

function bytes(data: Input, encoding?: BufferEncoding): Uint8Array {
  return typeof data === 'string' ? Buffer.from(data, encoding ?? 'utf8') : data;
}

class Digestible {
  private readonly chunks: Uint8Array[] = [];
  constructor(private readonly finish: (data: Uint8Array) => Uint8Array) {}
  update(data: Input, encoding?: BufferEncoding): this {
    this.chunks.push(bytes(data, encoding));
    return this;
  }
  digest(): Buffer;
  digest(encoding: BufferEncoding): string;
  digest(encoding?: BufferEncoding): Buffer | string {
    const out = Buffer.from(this.finish(Buffer.concat(this.chunks)));
    return encoding ? out.toString(encoding) : out;
  }
}

export function createHash(algorithm: string): Digestible {
  const hash = hashFor(algorithm);
  return new Digestible(data => hash(data));
}

export function createHmac(algorithm: string, key: Input): Digestible {
  const hash = hashFor(algorithm);
  return new Digestible(data => hmac(hash, bytes(key), data));
}

export function randomBytes(size: number): Buffer {
  return Buffer.from(globalThis.crypto.getRandomValues(new Uint8Array(size)));
}

export function randomUUID(): string {
  return globalThis.crypto.randomUUID();
}

export function randomInt(min: number, max?: number): number {
  const [lo, hi] = max === undefined ? [0, min] : [min, max];
  const [sample = 0] = globalThis.crypto.getRandomValues(new Uint32Array(1));
  return lo + Math.floor((sample / 2 ** 32) * (hi - lo));
}

export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) throw new RangeError('Input buffers must have the same byte length');
  return a.reduce((diff, byte, i) => diff | (byte ^ (b[i] ?? 0)), 0) === 0;
}

export const webcrypto = globalThis.crypto;

function unavailable(name: string): () => never {
  return () => {
    throw new Error(`crypto.${name} is not available in the browser build`);
  };
}

export const createPublicKey = unavailable('createPublicKey');
export const createPrivateKey = unavailable('createPrivateKey');
export const createSecretKey = unavailable('createSecretKey');
export const generateKeyPairSync = unavailable('generateKeyPairSync');
export const sign = unavailable('sign');
export const verify = unavailable('verify');
export const hkdfSync = unavailable('hkdfSync');
export const scryptSync = unavailable('scryptSync');
export const pbkdf2Sync = unavailable('pbkdf2Sync');
export const createCipheriv = unavailable('createCipheriv');
export const createDecipheriv = unavailable('createDecipheriv');
export class KeyObject {}

export default {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
  randomInt,
  timingSafeEqual,
  webcrypto,
  createPublicKey,
  createPrivateKey,
  createSecretKey,
  generateKeyPairSync,
  sign,
  verify,
  hkdfSync,
  scryptSync,
  pbkdf2Sync,
  createCipheriv,
  createDecipheriv,
  KeyObject,
};
