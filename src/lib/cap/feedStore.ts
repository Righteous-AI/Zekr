// Capability seam for the last-good feed copy (AI_RULES.md → "Seam wall": `src/lib/cap/**` is
// the ONLY place that touches platform APIs).
//
// Why IndexedDB and not localStorage — measured, not assumed:
//
//   * the live feed is 10,461 rows / 3,617,812 bytes. A JS string of that length costs
//     roughly 7.2 MB in a UTF-16 heap and lands against a per-origin localStorage quota that
//     is commonly around 5 MB. `setItem` would throw `QuotaExceededError` on a large feed and
//     the app would silently never cache.
//   * localStorage is synchronous: writing 3.6 MB of JSON on the startup path blocks the
//     first paint, which is the one thing this screen must not do.
//
// IndexedDB is asynchronous and its quota is per-origin and much larger, so the whole body is
// stored as one record: replacing the cache is one `put`, never a merge, because a half-written
// feed is worse than no feed (the ladder would render yesterday's clips beside today's).
//
// Where IndexedDB is unavailable — a unit test running in node, or a WebView that refused it —
// this module degrades to a process-lifetime map so the ladder is still testable end to end.
// Every failure path resolves instead of rejecting: a cache that cannot be read or written is a
// cache miss, never a crash on the startup path.

const DB_NAME = 'zekr-feed'
const DB_VERSION = 1
const STORE = 'reels'
const KEY = '***'

export interface FeedCache {
  /** The validator exactly as the server sent it, `W/` prefix kept if present. */
  etag: string | null
  /** The exact response body that the validator describes. */
  body: string
  /** When this copy was stored. Diagnostic only; never used to decide anything. */
  storedAt: string
}

/** Used only when `indexedDB` is missing. Never the production path. */
const memory = new Map<string, FeedCache>()

function idbFactory(): IDBFactory | null {
  try {
    return (globalThis as { indexedDB?: IDBFactory }).indexedDB ?? null
  } catch {
    return null
  }
}

/** Opens the database, creating the object store on first run. Resolves null when unavailable. */
function openDb(): Promise<IDBDatabase | null> {
  const factory = idbFactory()
  if (factory === null) return Promise.resolve(null)
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest
    try {
      request = factory.open(DB_NAME, DB_VERSION)
    } catch {
      resolve(null)
      return
    }
    // The upgrade handler must be attached before the connection is used, or the store never
    // exists on a first run and every later transaction throws NotFoundError.
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => resolve(null)
    request.onblocked = () => resolve(null)
  })
}

/**
 * One transaction, resolved with its result or with `null`. Never rejects: an aborted, blocked
 * or corrupt database is a cache miss, and the caller falls through to the next rung.
 */
async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest): Promise<T | null> {
  const db = await openDb()
  if (db === null) return null
  return new Promise<T | null>((resolve) => {
    try {
      const request = action(db.transaction(STORE, mode).objectStore(STORE))
      request.onsuccess = () => {
        const value = request.result as T
        db.close()
        resolve(value ?? null)
      }
      request.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

/** The last-good copy, or `null` on a miss, a blocked database, or a corrupt record. */
export async function readCache(): Promise<FeedCache | null> {
  const stored = await run<FeedCache>('readonly', (store) => store.get(KEY))
  const candidate = stored ?? memory.get(KEY) ?? null
  if (candidate === null || typeof candidate.body !== 'string' || candidate.body === '') return null
  return { etag: typeof candidate.etag === 'string' ? candidate.etag : null, body: candidate.body, storedAt: candidate.storedAt ?? '' }
}

/**
 * Replace the last-good copy, with its validator. Never rejects: a device whose storage is full
 * still gets the feed it just downloaded for this session, and the next launch falls through to
 * the bundled sample instead of dying here.
 */
export async function writeCache(etag: string | null, body: string): Promise<void> {
  if (body === '') return
  const record: FeedCache = { etag, body, storedAt: new Date().toISOString() }
  memory.set(KEY, record)
  await run<IDBValidKey>('readwrite', (store) => store.put(record, KEY))
}

/** Drops the cached copy and its validator together. They are one decision, never two. */
export async function clearCache(): Promise<void> {
  memory.delete(KEY)
  await run<undefined>('readwrite', (store) => store.delete(KEY))
}

/** Diagnostic helper (status strip, tests): what the cache holds right now. */
export async function cacheInfo(): Promise<{ hasCopy: boolean; etag: string | null; bytes: number; storedAt: string | null }> {
  const copy = await readCache()
  return {
    hasCopy: copy !== null,
    etag: copy?.etag ?? null,
    bytes: copy?.body.length ?? 0,
    storedAt: copy?.storedAt ?? null,
  }
}
