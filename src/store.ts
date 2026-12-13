// Records and the device key live in IndexedDB on this device only. Nothing is uploaded.
export interface PledgeBody {
  id: string;
  label: string;
  weightG: number;
  sizeMm: { w: number; h: number };
  cardFound: boolean;
  createdAt: string;
  /** SHA-256 of the stored image (data URL text), hex. */
  imageSha256: string;
}

export interface PledgeRecord {
  body: PledgeBody;
  /** Rectified ornament area, JPEG data URL. */
  image: string;
  /** ECDSA P-256 / SHA-256 signature over the canonical body, base64. */
  sig: string;
  /** Signer's public key, raw uncompressed, base64. */
  pub: string;
  demo?: boolean;
}

type StoreName = 'records' | 'keys';
let dbp: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('svarna-saboot', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('records');
      r.result.createObjectStore('keys');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((res, rej) => {
        const t = d.transaction(store, mode);
        const req = fn(t.objectStore(store));
        t.oncomplete = () => res(req.result as T);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error ?? new Error('aborted'));
      }),
  );
}

export const putRecord = (r: PledgeRecord) => run<IDBValidKey>('records', 'readwrite', (s) => s.put(r, r.body.id));
export const getRecord = (id: string) => run<PledgeRecord | undefined>('records', 'readonly', (s) => s.get(id));
export const deleteRecord = (id: string) => run<undefined>('records', 'readwrite', (s) => s.delete(id));
export async function listRecords(): Promise<PledgeRecord[]> {
  const all = await run<PledgeRecord[]>('records', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.body.createdAt.localeCompare(a.body.createdAt));
}
export const getKey = () => run<CryptoKeyPair | undefined>('keys', 'readonly', (s) => s.get('device'));
export const putKey = (k: CryptoKeyPair) => run<IDBValidKey>('keys', 'readwrite', (s) => s.put(k, 'device'));
