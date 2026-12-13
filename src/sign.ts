// Device key signing (WebCrypto ECDSA P-256), adapted from saboot-clean src/k/payload.ts. The private key is generated
// non-extractable and kept in IndexedDB: it signs on this device and cannot be copied out. This is a browser "device key",
// not Android's hardware Keystore (that is the native version, later).
import { getKey, putKey, type PledgeBody, type PledgeRecord } from './store';

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder();

export const toHex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, '0')).join('');
const toB64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export async function sha256Hex(text: string): Promise<string> {
  return toHex(await subtle().digest('SHA-256', enc.encode(text)));
}

/** Fixed key order, so the same record always signs the same bytes. */
export function canonical(b: PledgeBody): string {
  return JSON.stringify([b.id, b.label, b.weightG, b.sizeMm.w, b.sizeMm.h, b.cardFound, b.createdAt, b.imageSha256]);
}

export async function deviceKey(): Promise<CryptoKeyPair> {
  const have = await getKey();
  if (have) return have;
  const k = (await subtle().generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])) as CryptoKeyPair;
  await putKey(k);
  return k;
}

export async function signRecord(body: PledgeBody, image: string): Promise<PledgeRecord> {
  const k = await deviceKey();
  const sig = await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, k.privateKey, enc.encode(canonical(body)));
  const pub = await subtle().exportKey('raw', k.publicKey);
  return { body, image, sig: toB64(sig), pub: toB64(pub) };
}

export type Check = { ok: true } | { ok: false; why: 'image-changed' | 'signature-invalid' | 'other-device' };

/** Verify on open: the image must still hash to what was signed, the signer must be this phone's key, and the signature
 * must hold for the stored body. (A record exported to another phone needs that phone to trust this key: later work.) */
export async function verifyRecord(r: PledgeRecord): Promise<Check> {
  if ((await sha256Hex(r.image)) !== r.body.imageSha256) return { ok: false, why: 'image-changed' };
  // the key in the record must be this phone's key: otherwise someone could re-sign an edited record with their own key
  const mine = toB64(await subtle().exportKey('raw', (await deviceKey()).publicKey));
  if (r.pub !== mine) return { ok: false, why: 'other-device' };
  try {
    const pub = await subtle().importKey('raw', fromB64(r.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    const ok = await subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64(r.sig), enc.encode(canonical(r.body)));
    return ok ? { ok: true } : { ok: false, why: 'signature-invalid' };
  } catch {
    return { ok: false, why: 'signature-invalid' };
  }
}
