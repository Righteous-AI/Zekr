// B39 — the settings store's own legs (operator item 2, the state half; no UI anywhere in this card).
//
// Six legs, one per promise the store makes: the defaults as law, the device language with Arabic
// behind it, a hostile stored record, the write path including a platform that refuses it, the
// subscription the settings screen (B41) and the player (B42) will both read, and the location law
// that keeps `localStorage` dot-access inside `src/lib/cap/settingsStore.ts` alone.
//
// The environment is node, so `localStorage` does not exist: each leg installs a recording fake on
// `globalThis` and takes it away again, and `navigator` — which node answers with 'en-US', measured —
// is re-defined per leg so the device can be asked about honestly. Nothing is mocked inside the
// store: the merge rules, the coercions and the fallback are the shipped module under test.
//
// The `src/lib/cap/` home is not this file's choice. The shipped fence leg "storage lives behind
// src/lib/cap/, so pages cannot touch platform globals" owns it and stays byte-unchanged; the leg
// below is the matching pin for the dot-access rule, so the rule is enforced in two places.

import { readFileSync, readdirSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  STORAGE_KEY,
  getSettings,
  setAutoplay,
  setChannelPick,
  setLanguage,
  setSound,
  setTheme,
  subscribeSettings,
  updateSettings,
  type Settings,
} from '../src/lib/cap/settingsStore'

const STORE_FILE = join('src', 'lib', 'cap', 'settingsStore.ts')
const SRC_DIR = 'src'
const CODE_EXT = ['.ts', '.tsx', '.js', '.jsx']

const LAW: Settings = { autoplay: true, sound: true, theme: 'system', language: 'ar', channelPick: null, resolution: '360', captions: false }

/** Every `src/` source file, normalised — the same walk the fence uses, so both pins sweep alike. */
function codeFiles(): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(join(dir, entry.name)) : [join(dir, entry.name)],
    )
  return walk(SRC_DIR)
    .filter((f) => CODE_EXT.includes(extname(f)))
    .map((f) => normalize(f))
    .sort()
}

let store: { record: Map<string, string>; attempts: string[] }
let savedNavigator: PropertyDescriptor | undefined

/** Put a `localStorage` on the platform, optionally one that refuses every write. */
function installStorage(refuseWrites = false) {
  const record = new Map<string, string>()
  const attempts: string[] = []
  ;(globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string): string | null => (record.has(key) ? (record.get(key) as string) : null),
    setItem: (key: string, value: string): void => {
      attempts.push(key)
      if (refuseWrites) throw new Error('QuotaExceededError: this device refuses writes')
      record.set(key, value)
    },
    removeItem: (key: string): void => {
      record.delete(key)
    },
    clear: (): void => {
      record.clear()
    },
  }
  store = { record, attempts }
  return store
}

/** Say what the device speaks; `null` stands for a platform with no `navigator` at all. */
function useDevice(languages: string[] | null) {
  Object.defineProperty(globalThis, 'navigator', {
    value: languages === null ? undefined : { languages, language: languages[0] ?? '' },
    configurable: true,
    writable: true,
  })
}

/** Plant bytes straight into the store, bypassing every rule under test. */
function seed(body: string) {
  store.record.set(STORAGE_KEY, body)
}

beforeEach(() => {
  savedNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  installStorage()
  useDevice([]) // a device that cannot answer: the fallback is the answer
})

afterEach(() => {
  delete (globalThis as Record<string, unknown>).localStorage
  if (savedNavigator) Object.defineProperty(globalThis, 'navigator', savedNavigator)
  else delete (globalThis as Record<string, unknown>).navigator
})

describe('settings store: the defaults are law', () => {
  it('carries the five operator defaults exactly, and a device that cannot answer gets Arabic', () => {
    expect(DEFAULT_SETTINGS).toEqual(LAW)
    expect(STORAGE_KEY).toBe('zekr-settings-v1')
    // Nothing stored, nothing asked: the law answers.
    expect(getSettings()).toEqual(LAW)
    // A read never writes, and no caller is handed the shared default object to mutate.
    expect(store.record.size).toBe(0)
    expect(store.attempts).toEqual([])
    const first = getSettings()
    expect(first).not.toBe(DEFAULT_SETTINGS)
    first.autoplay = false
    expect(getSettings().autoplay).toBe(true)
  })
})

describe('settings store: the language', () => {
  it('follows the device when it speaks something this build ships, and falls back to Arabic when it does not', () => {
    useDevice(['ar-EG'])
    expect(getSettings().language).toBe('ar')
    useDevice(['en-US'])
    expect(getSettings().language).toBe('en')
    useDevice(['fr-FR'])
    expect(getSettings().language).toBe('ar')
    // 'arc' (Aramaic) is not Arabic: the primary subtag must match whole.
    useDevice(['arc'])
    expect(getSettings().language).toBe('ar')
    useDevice(['ar'])
    expect(getSettings().language).toBe('ar')
    useDevice(null)
    expect(getSettings().language).toBe('ar')
    useDevice([])
    expect(getSettings().language).toBe('ar')
    // Once the user has chosen, the device no longer votes.
    updateSettings({ language: 'en' })
    useDevice(['ar-EG'])
    expect(getSettings().language).toBe('en')
    // And a stored language this build cannot render falls back rather than reaching a screen.
    seed('{"language":"fr"}')
    expect(getSettings().language).toBe('ar')
  })
})

describe('settings store: a hostile record', () => {
  it('reads a corrupt, foreign or half-written record as a miss and falls back key by key', () => {
    for (const junk of ['not json at all', '', '[]', 'null', '"a string"', '42', '{}']) {
      seed(junk)
      expect(getSettings(), junk).toEqual(LAW)
    }
    // Wrong shape per key: each key falls back on its own, and an unknown key is simply ignored.
    seed('{"autoplay":"yes","sound":1,"theme":"neon","language":"klingon","channelPick":42,"future":{"a":1}}')
    const guarded = getSettings()
    expect(guarded).toEqual(LAW)
    expect(Object.keys(guarded).sort()).toEqual(['autoplay', 'captions', 'channelPick', 'language', 'resolution', 'sound', 'theme'])
    // A partial record keeps every part it can use.
    seed('{"sound":false,"theme":"dark"}')
    expect(getSettings()).toEqual({ ...LAW, sound: false, theme: 'dark' })
    // An empty channel pick is the absence of a pick, which is every channel.
    seed('{"channelPick":""}')
    expect(getSettings().channelPick).toBe(null)
    seed('{"channelPick":"UCzPBBUB3SQlDx7EO00YawkQ"}')
    expect(getSettings().channelPick).toBe('UCzPBBUB3SQlDx7EO00YawkQ')
  })
})

describe('settings store: the write path', () => {
  it('stores one record under one key, treats an explicit null as a value, and survives a platform that refuses the write', () => {
    const next = updateSettings({ autoplay: false, theme: 'dark' })
    expect(next).toEqual({ ...LAW, autoplay: false, theme: 'dark' })
    expect(store.attempts).toEqual([STORAGE_KEY]) // one write, whole, under one key
    expect(store.record.size).toBe(1)
    expect([...store.record.keys()]).toEqual([STORAGE_KEY])
    expect(JSON.parse(store.record.get(STORAGE_KEY) as string)).toEqual(next)
    expect(getSettings()).toEqual(next)
    // One setter per key, and each touches only its own key.
    expect(setSound(false).sound).toBe(false)
    expect(setTheme('light').theme).toBe('light')
    expect(setAutoplay(true).autoplay).toBe(true)
    expect(setLanguage('en').language).toBe('en')
    expect(getSettings()).toEqual({ autoplay: true, sound: false, theme: 'light', language: 'en', channelPick: null, resolution: '360', captions: false })
    // `null` means every channel, so un-pinning is a change and not an ignored patch.
    expect(setChannelPick('UCzPBBUB3SQlDx7EO00YawkQ').channelPick).toBe('UCzPBBUB3SQlDx7EO00YawkQ')
    expect(getSettings().channelPick).toBe('UCzPBBUB3SQlDx7EO00YawkQ')
    expect(setChannelPick(null).channelPick).toBe(null)
    expect(getSettings().channelPick).toBe(null)
    // A platform that refuses the write: the change still reaches the caller, and the next read
    // reports what storage actually holds rather than pretending the record exists.
    installStorage(true)
    const refused = updateSettings({ sound: false })
    expect(refused.sound).toBe(false)
    expect(store.attempts).toEqual([STORAGE_KEY])
    expect(store.record.size).toBe(0)
    expect(getSettings().sound).toBe(true)
  })
})

describe('settings store: the subscription', () => {
  it('tells every subscriber, keeps a throwing listener from silencing the rest, and stops on unsubscribe', () => {
    const seenA: Settings[] = []
    const seenB: Settings[] = []
    let deafCalls = 0
    const offA = subscribeSettings((s) => {
      seenA.push(s)
    })
    const offDeaf = subscribeSettings(() => {
      deafCalls += 1
      throw new Error('a screen that blew up in its own redraw')
    })
    const offB = subscribeSettings((s) => {
      seenB.push(s)
    })
    const next = updateSettings({ autoplay: false })
    expect(seenA).toEqual([next])
    expect(seenB).toEqual([next])
    expect(deafCalls).toBe(1) // it was asked, and its throw was contained
    offA()
    offA() // a second unsubscribe is harmless
    const after = updateSettings({ theme: 'light' })
    expect(seenA).toEqual([next])
    expect(seenB).toEqual([next, after])
    offDeaf()
    offB()
    updateSettings({ sound: false })
    expect(seenB).toHaveLength(2) // nothing is left subscribed behind this leg
  })
})

describe('settings store: the location law', () => {
  it('keeps localStorage dot-access inside the store file, and the store stands behind src/lib/cap/', () => {
    const readers = codeFiles().filter((f) => readFileSync(f, 'latin1').includes('localStorage.'))
    expect(readers.length, 'no file reads localStorage at all -- refuses to pass blind').toBeGreaterThan(0)
    expect(readers, 'a second localStorage holder appeared in src/').toEqual([STORE_FILE])
    expect(readFileSync(STORE_FILE, 'latin1')).toContain('localStorage.')
    // The home the fence chose: three path segments deep, inside the capability wall.
    expect(STORE_FILE.split('/').slice(0, 3).join('/')).toBe('src/lib/cap')
    // Deliberately NOT asserted here: that nothing imports the store yet. B41 wires the first screen
    // and that import is its own card's business; a pin on today's silence would only fire later.
  })
})
