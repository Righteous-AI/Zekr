// Capability seam for user settings (AI_RULES.md → "Seam wall": `src/lib/cap/**` is the ONLY place
// that touches platform APIs).
//
// Why this file lives in `cap/` and not beside the feed code — measured, not assumed: the shipped
// fence leg "storage lives behind src/lib/cap/, so pages cannot touch platform globals"
// (`tests/network-fence.test.ts`) scans every `src/lib/` module outside `cap/` for the word
// `localStorage`, and this store is a `localStorage` holder by design. `tests/settings-store.test.ts`
// carries the matching leg for the dot-access rule, so the rule is held in two places and can drift
// in neither. The fence file itself is untouched by this card: the fence chose the home.
//
// The defaults are law, not suggestions (operator item 2, wording in README → "Assumptions"):
//
//   autoplay     ON      the next clip starts on its own, as it does in every short-video feed
//   sound        ON      a reel that arrives muted is a reel nobody hears
//   theme        system  follow the handset; 'light' and 'dark' are the two overrides
//   language     ar      the device is asked first, Arabic is the answer when it cannot say
//   channelPick  null    no channel is pinned, so the whole roster is in the pool
//
// Storage is local-only: nothing in this file sends anything anywhere. Every read is defensive — a
// corrupt, foreign or half-written record is a MISS, and the defaults answer instead of a crash on
// the startup path. There is deliberately no cache here: settings are read rarely, and a screen must
// never render a value some other screen changed. The consequence is named rather than hidden: when
// the platform refuses a write (quota, or a WebView that denied storage), the change still reaches
// every subscriber for this session, and the next read reports what storage actually holds.
//
// B41 (the settings screen) and B42 (the player) are the readers. This module is state only: no UI,
// no styling, no subscription to the feed.

export const STORAGE_KEY = 'zekr-settings-v1'

export type Theme = 'system' | 'light' | 'dark'

const THEMES: readonly Theme[] = ['system', 'light', 'dark']
/** The languages this build ships a catalog for; anything else falls back. */
const LANGUAGES = ['ar', 'en']

/** Playback heights the settings screen offers. 'auto' leaves the choice to YouTube. */
export const RESOLUTIONS = ['auto', '144', '240', '360', '480', '720', '1080'] as const
export type Resolution = (typeof RESOLUTIONS)[number]

export interface Settings {
  autoplay: boolean
  sound: boolean
  theme: Theme
  /** A primary language subtag ('ar', 'en'), never a full device tag. */
  language: string
  /** A pinned channel id, or `null` for every channel. */
  channelPick: string | null
  /** Requested playback height for every reel. Default '360'. */
  resolution: Resolution
  /** Captions on or off for every reel. Default off. */
  captions: boolean
}

/** The operator's defaults, spelled once. Consumers get a copy, never this object. */
export const DEFAULT_SETTINGS: Settings = {
  autoplay: true,
  sound: true,
  theme: 'system',
  language: 'ar',
  channelPick: null,
  resolution: '360',
  captions: false,
}

type Listener = (next: Settings) => void

const listeners = new Set<Listener>()

const asBool = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback)

const asTheme = (value: unknown, fallback: Theme): Theme =>
  THEMES.includes(value as Theme) ? (value as Theme) : fallback

const asResolution = (value: unknown, fallback: Resolution): Resolution =>
  RESOLUTIONS.includes(value as Resolution) ? (value as Resolution) : fallback

/** Only a language this build can actually render is kept; the rest fall back. */
const asLanguage = (value: unknown, fallback: string): string => {
  if (typeof value !== 'string') return fallback
  const primary = value.trim().toLowerCase().split('-')[0]
  return LANGUAGES.includes(primary) ? primary : fallback
}

/** `null` is a value (all channels), not an absence — an empty string is the absence. */
const asChannelPick = (value: unknown, fallback: string | null): string | null => {
  if (value === null) return null
  if (typeof value === 'string' && value.trim() !== '') return value.trim()
  return fallback
}

/** What the device says it speaks, or `null` when the platform will not say. */
function deviceLanguage(): string | null {
  const nav = (globalThis as { navigator?: { languages?: readonly string[]; language?: string } }).navigator
  const tags = nav?.languages ?? (typeof nav?.language === 'string' && nav.language !== '' ? [nav.language] : [])
  for (const tag of tags) {
    const primary = typeof tag === 'string' ? tag.trim().toLowerCase().split('-')[0] : ''
    if (LANGUAGES.includes(primary)) return primary
  }
  return null
}

/** The language to answer with when nothing was stored: the device, else Arabic. */
function fallbackLanguage(): string {
  return deviceLanguage() ?? DEFAULT_SETTINGS.language
}

/** The stored record, or `null` for "nothing usable here" — never a throw. */
function readStored(): Partial<Record<keyof Settings, unknown>> | null {
  let raw: string | null
  try {
    if (typeof localStorage === 'undefined') return null
    raw = localStorage.getItem(STORAGE_KEY)
  } catch {
    return null // a platform that refuses even a read is a settings miss
  }
  if (raw === null || raw === '') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null // a truncated write is not a record
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  return parsed as Partial<Record<keyof Settings, unknown>>
}

/** Replace the record whole. Reports whether the platform took it; never throws. */
function writeStored(next: Settings): boolean {
  try {
    if (typeof localStorage === 'undefined') return false
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    return true
  } catch {
    return false // quota exceeded, or a WebView that denied storage: a miss, not a crash
  }
}

/**
 * The settings in force: the stored record merged over the defaults, key by key. Unknown stored
 * keys are ignored (a newer build's record still reads), and a value of the wrong shape falls back
 * rather than reaching a screen.
 */
export function getSettings(): Settings {
  const stored = readStored()
  if (stored === null) return { ...DEFAULT_SETTINGS, language: fallbackLanguage() }
  return {
    autoplay: asBool(stored.autoplay, DEFAULT_SETTINGS.autoplay),
    sound: asBool(stored.sound, DEFAULT_SETTINGS.sound),
    theme: asTheme(stored.theme, DEFAULT_SETTINGS.theme),
    language: asLanguage(stored.language, fallbackLanguage()),
    channelPick: asChannelPick(stored.channelPick, DEFAULT_SETTINGS.channelPick),
    resolution: asResolution(stored.resolution, DEFAULT_SETTINGS.resolution),
    captions: asBool(stored.captions, DEFAULT_SETTINGS.captions),
  }
}

/**
 * Merge a patch over the settings in force, store the result whole, and tell every subscriber.
 * Unknown patch keys are dropped; a value that fails its own check keeps the current one, so a
 * screen can hand this function a whole form and nothing more.
 */
export function updateSettings(patch: Partial<Settings>): Settings {
  const current = getSettings()
  const next: Settings = {
    autoplay: 'autoplay' in patch ? asBool(patch.autoplay, current.autoplay) : current.autoplay,
    sound: 'sound' in patch ? asBool(patch.sound, current.sound) : current.sound,
    theme: 'theme' in patch ? asTheme(patch.theme, current.theme) : current.theme,
    language: 'language' in patch ? asLanguage(patch.language, current.language) : current.language,
    channelPick: 'channelPick' in patch ? asChannelPick(patch.channelPick, current.channelPick) : current.channelPick,
    resolution: 'resolution' in patch ? asResolution(patch.resolution, current.resolution) : current.resolution,
    captions: 'captions' in patch ? asBool(patch.captions, current.captions) : current.captions,
  }
  writeStored(next)
  for (const listener of [...listeners]) {
    try {
      listener(next)
    } catch {
      // One deaf listener must not silence the rest, and must not undo the change.
    }
  }
  return next
}

/** One setter per key (operator item 2), each a named path into `updateSettings`. */
export function setAutoplay(autoplay: boolean): Settings {
  return updateSettings({ autoplay })
}

export function setSound(sound: boolean): Settings {
  return updateSettings({ sound })
}

export function setTheme(theme: Theme): Settings {
  return updateSettings({ theme })
}

export function setLanguage(language: string): Settings {
  return updateSettings({ language })
}

export function setChannelPick(channelPick: string | null): Settings {
  return updateSettings({ channelPick })
}

/**
 * Watch the settings. The returned function is the unsubscribe a screen calls on cleanup; calling
 * it twice, or after another listener has gone, is harmless.
 */
export function subscribeSettings(listener: Listener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
