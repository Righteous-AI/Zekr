// The feed document and the row shape the app consumes.
//
// The live document is `zekr-reels-v3`: rows plus a `channels` table, because the app must
// pick a channel first and then a clip from it — a flat shuffle of 10,461 rows lets the
// biggest channel swallow the small ones whole (operator ruling 2026-11-28).
//
// The bundled first-run sample is `zekr-reels-v1`: a development list with no channel id,
// no publish time and no duration. Both are read through `normalise()` so the app has one
// row shape to render and one picker to test, and the difference lives here alone.

export const FEED_SCHEMA = 'zekr-reels-v3'
export const SAMPLE_SCHEMA = 'zekr-reels-v1'

/** A video id is an 11-char YouTube id and nothing else. */
export const VIDEO_ID = /^[0-9A-Za-z_-]{11}$/

/** A channel id is a YouTube channel id (`UC…`). Sample rows have none and get `null`. */
export const CHANNEL_ID = /^UC[0-9A-Za-z_-]{22}$/

export interface Reel {
  id: string
  platform: 'youtube'
  url: string
  title: string
  channel: string
  /** `null` only for the bundled development sample, which has no channel ids. */
  channelId: string | null
  tags: string[]
  categories: string[]
  /** ISO string, or `null` in the sample. Used only for tie-breaking in the picker. */
  publishedAt: string | null
  durationSec: number | null
}

export interface ChannelRow {
  channelId: string
  channel: string
  handle: string
  count: number
}

export interface Feed {
  schema: string
  generatedAt: string | null
  count: number
  channels: ChannelRow[]
  reels: Reel[]
  /** Where this copy came from, for the status strip. Set by the caller, never by the feed. */
  origin: 'network' | 'cache' | 'sample'
  /** Prose fields the builder may attach (attribution, notices). Never rendered as data. */
  note?: string
  attribution?: string
  license?: string
  notice?: string
}

interface RawRow {
  id?: unknown
  platform?: unknown
  url?: unknown
  title?: unknown
  channel?: unknown
  channelId?: unknown
  tags?: unknown
  categories?: unknown
  publishedAt?: unknown
  durationSec?: unknown
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '')
const strOrNull = (v: unknown): string | null => (typeof v === 'string' && v !== '' ? v : null)

const strList = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []

/** A row is renderable only if a player can be built from it: an id and a title. */
function toReel(raw: unknown): Reel | null {
  const r = (raw ?? {}) as RawRow
  const id = str(r.id)
  if (!VIDEO_ID.test(id)) return null
  const title = str(r.title).trim()
  if (title === '') return null
  // Anything that is not a YouTube video is dropped, not smuggled through: the only embed
  // player this build ships is YouTube's. A future second platform is a design step, not a
  // tolerance in this parser.
  if (r.platform !== 'youtube') return null
  const cid = strOrNull(r.channelId)
  return {
    id,
    platform: 'youtube',
    url: str(r.url),
    title,
    channel: str(r.channel).trim() || '—',
    channelId: cid !== null && CHANNEL_ID.test(cid) ? cid : null,
    tags: strList(r.tags),
    categories: strList(r.categories),
    publishedAt: strOrNull(r.publishedAt),
    durationSec: typeof r.durationSec === 'number' && r.durationSec > 0 ? r.durationSec : null,
  }
}

/**
 * Accepts a `zekr-reels-v3` or `zekr-reels-v1` document and returns one usable `Feed`.
 *
 * Returns `null` when nothing usable survives — the caller then falls back to the next copy.
 * It never throws, because it parses bytes that crossed a network.
 */
export function normalise(doc: unknown, origin: Feed['origin']): Feed | null {
  const d = (doc ?? {}) as Record<string, unknown>
  const rawReels = Array.isArray(d.reels) ? d.reels : []
  const reels = rawReels.map(toReel).filter((r): r is Reel => r !== null)
  if (reels.length === 0) return null

  const seen = new Set<string>()
  const unique = reels.filter((r) => {
    if (seen.has(r.id)) return false
    seen.add(r.id)
    return true
  })

  const rawChannels = Array.isArray(d.channels) ? d.channels : []
  const channels = rawChannels
    .map((c) => {
      const row = (c ?? {}) as Record<string, unknown>
      const channelId = str(row.channelId)
      if (!CHANNEL_ID.test(channelId)) return null
      return {
        channelId,
        channel: str(row.channel).trim() || channelId,
        handle: str(row.handle).trim() || str(row.channel).trim() || channelId,
        count: typeof row.count === 'number' && row.count > 0 ? row.count : 0,
      }
    })
    .filter((c): c is ChannelRow => c !== null)

  // Rows are grouped by channel id by the picker itself. A document with NO `channels` table
  // (the bundled v1 sample) gets an empty table back rather than a synthesised one: a synthetic
  // group per row would let `usesChannelFirst()` claim channel-first balance for rows whose
  // channel identity is unknown, which is the exact lie this table exists to prevent.
  const present = new Set(unique.map((r) => r.channelId))
  const usableChannels = channels.filter((c) => present.has(c.channelId))

  return {
    schema: str(d.schema),
    generatedAt: strOrNull(d.generatedAt),
    count: unique.length,
    channels: usableChannels,
    reels: unique,
    origin,
    note: strOrNull(d.note) ?? undefined,
    attribution: strOrNull(d.attribution) ?? undefined,
    license: strOrNull(d.license) ?? undefined,
    notice: strOrNull(d.notice) ?? undefined,
  }
}

/** True only when a channel-first pick over this feed is honest. */
export function canPickByChannel(feed: Feed): boolean {
  return feed.channels.length > 0
}
