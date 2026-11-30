// THE CHANNEL PICKER POPULATED, graded (B52).
//
// E10 AMBER-3, on the record: the settings screen has offered a channel picker since B41 whose only
// supply was a prop with an empty default that nobody passed, so the select rendered its placeholder
// row and nothing else — E10 counted ONE option document-wide — and the `channelPick` it wrote was
// read by nothing in the page. This file holds the picker to the two things that fix that: the list
// it shows arrives through the app's one feed door (`loadFeed`) mapped by the screen's own exported
// mapper, and the value it edits is the store's `channelPick` (B39's law, byte-unchanged).
//
// WITNESS SHAPE, and the honest limit of it. The lane ships no DOM environment (D-14/B31 owns that
// door), so every render here is `renderToStaticMarkup` — which never runs effects. Two consequences
// are used deliberately:
//   * census truths (option counts, order, labels, which option is selected) ride RENDERED MARKUP
//     of the real screen at seeded props — that is where a count can actually be counted;
//   * the wiring graph (who reads the feed, how often, through which door, and what a selection
//     writes) cannot be observed in a static render at all, so it rides a SOURCE-READ CARRIER test:
//     the bytes that do the wiring are pinned where they live. No leg here pretends to have fired an
//     effect or dispatched a change event — the tap, the request and the resulting feed order stay
//     E11's device leg, named at the foot of this file rather than claimed by it.
//
// `tests/channel-picker.test.ts` is a `.ts` file: JSX is not legal in it, hence `createElement`.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import SettingsPage, { channelOptions } from '../src/pages/SettingsPage'
import { STORAGE_KEY, getSettings, updateSettings } from '../src/lib/cap/settingsStore'
import { MESSAGES } from '../src/i18n/messages'
import type { ChannelRow } from '../src/types/reel'

/** One choice in the picker — the screen's own seam, spelled here to type the fixtures. */
type ChannelOption = { id: string; name?: string }

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const pageSource = read('../src/pages/SettingsPage.tsx')
const feedSource = read('../src/pages/FeedPage.tsx')

/** Lines of a source string carrying a token, 1-based, so a failure names the line it found. */
function linesWith(source: string, token: string): number[] {
  return source
    .split('\n')
    .map((line, index) => (line.includes(token) ? index + 1 : 0))
    .filter((line) => line > 0)
}

/** A payload row, spelled the way `src/types/reel.ts` spells one. */
function row(channelId: string, channel: string, count = 1): ChannelRow {
  return { channelId, channel, handle: `@${channelId}`, count }
}

// ------------------------------------------------------------------------ fake storage (B39 species)

let record: Map<string, string>

/** The B39-precedent storage fake (node has no `localStorage`): a Map on `globalThis`. */
function installStorage(seed?: Record<string, unknown>) {
  record = new Map<string, string>()
  if (seed !== undefined) record.set(STORAGE_KEY, JSON.stringify(seed))
  ;(globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string): string | null => (record.has(key) ? (record.get(key) as string) : null),
    setItem: (key: string, value: string): void => {
      record.set(key, value)
    },
    removeItem: (key: string): void => {
      record.delete(key)
    },
    clear: (): void => {
      record.clear()
    },
  }
}

function storedSettings(): Record<string, unknown> {
  return JSON.parse(record.get(STORAGE_KEY) ?? '{}') as Record<string, unknown>
}

beforeEach(() => {
  installStorage()
})

afterEach(() => {
  delete (globalThis as Record<string, unknown>).localStorage
})

// --------------------------------------------------------------------- the screen read as a document

type Option = { value: string; label: string; selected: boolean }

/**
 * The screen's markup. `channels` is the caller's override; omit it for the screen's own default.
 *
 * B56 PIN RETIREMENT (ruled by the card, one of three files): since §3 the screen carries its own
 * touch pair and a router hook, and that hook throws when the screen is rendered outside a router.
 * The memory router is a context provider that paints nothing, so every option count, order and
 * selected-state census below counts exactly what it counted before the wrap -- measured, not
 * assumed: the report diffs this screen's markup at B52's bytes against the wrapped bytes.
 */
function markup(props: { channels?: readonly ChannelOption[] } = {}): string {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(SettingsPage, props)))
}

/** The select's options in document order, with the values and labels the document carries. */
function options(html: string): Option[] {
  const block = html.match(/<select id="zekr-channel-pick"[\s\S]*?<\/select>/)
  expect(block, 'the screen renders a select').not.toBeNull()
  const found: Option[] = []
  for (const match of (block as RegExpMatchArray)[0].matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)) {
    const value = /value="([^"]*)"/.exec(match[1] ?? '')
    found.push({
      value: value === null ? '' : value[1],
      label: match[2],
      selected: /\bselected\b/.test(match[1] ?? ''),
    })
  }
  return found
}

/**
 * The payload's channel table: three rows, padded at both edges so the mapper's trim is proven from
 * each side, with clip counts that must ride along unheeded.
 */
const ROSTER = [row('UC-BADR', 'Badr  ', 12), row('UC-SURA', '  Sura', 3), row('UC-MUQA', 'Muqattam', 7)]
const ROSTER_IDS = ROSTER.map((one) => one.channelId)

/**
 * The same three channels spelled as the SCREEN's seam (`{ id, name }`), untrimmed-by-nobody because
 * a caller that passes the prop passes it already mapped. Census legs render THESE so a render fault
 * cannot hide behind the mapper and vice versa; one leg below renders the mapper's own output and
 * requires the identical document, which is what joins the two halves together.
 */
const CHANNELS: ChannelOption[] = [
  { id: 'UC-BADR', name: 'Badr' },
  { id: 'UC-SURA', name: 'Sura' },
  { id: 'UC-MUQA', name: 'Muqattam' },
]

describe('the channel picker: fed by the feed door, edited through the store door', () => {
  it('the picker renders every supplied channel plus the placeholder, names first', () => {
    const found = options(markup({ channels: CHANNELS }))

    // N channels plus the one placeholder. E10 measured 1 option document-wide; this is the shape
    // that replaces it, counted on the real screen rather than asserted about it.
    expect(found, 'one option per channel, plus the placeholder and nothing else').toHaveLength(
      ROSTER.length + 1,
    )

    // The placeholder is FIRST, and `''` is its value: every channel, B39's law literal.
    expect(found[0].value, 'the placeholder keeps the empty value').toBe('')
    expect(found[0].label, 'the placeholder is the shipped `channel` word, byte for byte').toBe(
      MESSAGES.allChannels.en,
    )

    // Order is the payload's order: the mapper invents no sort, so a reordered picker is a change.
    expect(found.slice(1).map((option) => option.value), 'ids in payload order').toEqual(ROSTER_IDS)

    // The bridge: the mapper's own output over the payload rows renders the SAME option list, so the
    // chain payload rows -> the one doorway -> picker options is one document, not two claims. And
    // that is where the trim becomes visible on screen: leg 11 pins the bytes, this line reads them.
    expect(
      options(markup({ channels: channelOptions(ROSTER) })),
      'the mapped payload renders the document the hand-spelled seam renders',
    ).toEqual(found)

    // Labels are the payload's OWN display names, trimmed — data, not copy (leg 11's trim, live).
    expect(
      found.slice(1).map((option) => option.label),
      'labels are the trimmed display names, the padding gone from both edges',
    ).toEqual(['Badr', 'Sura', 'Muqattam'])

    // A value is an ID, never a name: the store keeps a pin, and a display name is not an identity.
    expect(
      found.slice(1).filter((option) => option.value === option.label),
      'no option is valued by its display name',
    ).toEqual([])

    // Selection semantics UNCHANGED: with nothing pinned, the placeholder is the selection, and
    // exactly one option may claim that.
    expect(
      found.filter((option) => option.selected).map((option) => option.value),
      'unpinned means the placeholder is the one selection',
    ).toEqual([''])
  })

  it('an empty payload yields the placeholder alone, no invented options', () => {
    // The E10 datum guarded rather than celebrated: a payload that carries no channels must not grow
    // a list. `tests/data-truth.test.ts` pins the bundled sample at ZERO channel rows — precisely the
    // payload a bundled build hands this screen.
    const empty = options(markup({ channels: [] }))
    expect(empty, 'an empty payload is the placeholder alone').toHaveLength(1)
    expect(empty[0].value, 'and the placeholder is the all-channels row').toBe('')

    // No prop at all — the shape every pre-B52 caller still passes — renders the same document.
    const bare = options(markup())
    expect(bare, 'the default prop is the placeholder alone').toHaveLength(1)
    expect(bare[0].value, 'with no invented value to clear').toBe('')

    // The mapper cannot invent a row either: zero rows in, zero out.
    expect(channelOptions([]), 'the mapper synthesises nothing from nothing').toEqual([])

    // NAMED LIMIT: a static render never runs effects, so these censuses prove the screen invents
    // NOTHING when the supply is absent; they do not prove what the effect reads. That wiring is
    // pinned by source below, and what it returns on a handset is E11's leg.
  })

  it('a pick the payload does not carry keeps its repair row', () => {
    // A pin the list does not know is a state a user can be in: a channel dropped from the feed, or
    // a device that pinned one before a refresh. B41 appended such a row rather than dropping it, and
    // a picker that displayed "no pin" while the store held an id would be this screen lying about
    // the setting it exists to edit.
    installStorage({ channelPick: 'UC-GHOST', language: 'en' })
    const html = markup({ channels: CHANNELS })
    const found = options(html)

    expect(
      found.map((option) => option.value),
      'placeholder, payload rows in order, then the stored id the payload does not carry',
    ).toEqual(['', ...ROSTER_IDS, 'UC-GHOST'])

    const ghost = found.find((option) => option.value === 'UC-GHOST')
    expect(ghost, 'the stored id keeps its own row').toBeTruthy()
    expect((ghost as Option).selected, 'and it is the selected row, not the placeholder').toBe(true)
    expect(
      found.filter((option) => option.selected).map((option) => option.value),
      'exactly one option claims the selection',
    ).toEqual(['UC-GHOST'])
    expect((ghost as Option).label, 'a row the payload does not carry shows its id: the screen coins no name').toBe(
      'UC-GHOST',
    )

    // The Arabic witness, same screen: the direction flips and every word stays the catalog's.
    installStorage({ channelPick: 'UC-GHOST', language: 'ar' })
    const arabicHtml = markup({ channels: CHANNELS })
    const arabic = options(arabicHtml)
    expect(arabicHtml, 'the screen is directioned for the language it answers in').toContain('dir="rtl"')
    installStorage({ channelPick: 'UC-GHOST', language: 'en' })
    const englishHtml = markup({ channels: CHANNELS })
    expect(englishHtml, 'the same screen answers English left-to-right').toContain('dir="ltr"')
    expect(
      options(englishHtml)[0].label,
      'and the placeholder there is the catalog EN half — the pair ships, nothing is retyped',
    ).toBe(MESSAGES.allChannels.en)
    expect(
      arabic[0].label,
      'the placeholder label is the catalog AR half, byte for byte — retyped nowhere in the screen',
    ).toBe(MESSAGES.allChannels.ar)
    expect(
      arabic.map((option) => option.value),
      'option VALUES are ids, so the two languages carry identical values',
    ).toEqual(found.map((option) => option.value))
    expect(
      arabic.slice(1, ROSTER.length + 1).map((option) => option.label),
      'channel labels are payload data, never translated: the same bytes in ar as in en',
    ).toEqual(found.slice(1, ROSTER.length + 1).map((option) => option.label))
  })

  it('the selection reaches the store through the shipped door, inert no longer', () => {
    // The second half of the E10 datum: a change that changed nothing. The store half IS provable
    // live in node — the store is platform-safe here and it is the page's only write path.
    installStorage({ language: 'en' })
    expect(getSettings().channelPick, 'unpinned to begin with').toBeNull()

    const after = updateSettings({ channelPick: 'UC-SURA' })
    expect(after.channelPick, 'the setter reports the pin').toBe('UC-SURA')
    expect(getSettings().channelPick, 'and the next read agrees').toBe('UC-SURA')
    expect(storedSettings().channelPick, 'written to the record, not only to memory').toBe('UC-SURA')

    // And a pin the store holds becomes visible to the picker on the next render of this screen.
    installStorage({ language: 'en', channelPick: 'UC-SURA' })
    expect(
      options(markup({ channels: CHANNELS })).filter((option) => option.selected).map((option) => option.value),
      'the widget shows the stored pin',
    ).toEqual(['UC-SURA'])

    // Back to all channels: the widget's empty value means the store's null (B39's law).
    installStorage({ language: 'en', channelPick: null })
    expect(getSettings().channelPick, 'null reads back as null: the all-channels value, not an absence').toBeNull()
    expect(
      options(markup({ channels: CHANNELS })).filter((option) => option.selected).map((option) => option.value),
      'and the widget answers with the placeholder',
    ).toEqual([''])

    // THE CARRIER: the bytes that make all of the above the page's own path, pinned rather than
    // inferred, because a static render cannot dispatch a change event. The tap stays E11's.
    expect(pageSource, 'the select is CONTROLLED by the stored pin, never by a private copy').toContain(
      "value={settings.channelPick ?? ''}",
    )
    expect(
      linesWith(pageSource, "updateSettings({ channelPick: event.target.value === '' ? null : event.target.value })"),
      'exactly one line writes the pin, and it maps the widget empty value back to null',
    ).toHaveLength(1)
    expect(pageSource, 'the screen follows the store, so another writer repaints it').toContain(
      'subscribeSettings(setSettings)',
    )
    expect(
      linesWith(pageSource, 'localStorage').concat(linesWith(pageSource, 'sessionStorage')),
      'the screen touches no storage global: the store is the only persistence door',
    ).toEqual([])

    // One writer, HERE: no other surface in the app edits the pin.
    const writers = ['../src/components/ReelPlayer.tsx', '../src/routes.tsx'].filter(
      (rel) => read(rel).includes('channelPick'),
    )
    expect(writers, 'no second surface edits the picker setting: HERE-only, per the card').toEqual([])
  })

  it('the mapper is the only doorway: payload rows in, picker options out', () => {
    // PURE and TOTAL — the whole claim is testable without a platform.
    const input = [row('UC-A', '  Alpha ', 1), row('UC-B', 'Beta', 2)]
    const snapshot = JSON.parse(JSON.stringify(input))
    expect(channelOptions(input), 'ids and trimmed names, in order').toEqual([
      { id: 'UC-A', name: 'Alpha' },
      { id: 'UC-B', name: 'Beta' },
    ])
    expect(input, 'the mapper does not touch its input').toEqual(snapshot)
    expect(channelOptions(input), 'no hidden state: counts and clip totals ride along, and are ignored').toEqual(
      channelOptions([row('UC-A', '  Alpha ', 99), row('UC-B', 'Beta', 3)]),
    )
    expect(channelOptions([]), 'nothing in, nothing out').toEqual([])
    expect(
      channelOptions([row('UC-C', '   ', 1)]),
      'a blank name stays blank beside its id — the mapper coins nothing, the screen then shows the id',
    ).toEqual([{ id: 'UC-C', name: '' }])

    // ONE doorway: defined once, called once, and nothing in the screen builds options by hand.
    expect(linesWith(pageSource, 'export function channelOptions'), 'exactly one definition line').toHaveLength(1)
    expect(linesWith(pageSource, 'channelOptions('), 'the definition plus the one supply call').toHaveLength(2)
    expect(
      pageSource.slice(pageSource.indexOf('export function channelOptions')).split('\n')[0],
      'the exported mapper is the module-level function this leg just called',
    ).toMatch(/^export function channelOptions[(]/)
    expect(
      pageSource,
      'the body is the law: id from `channelId`, label from the display name, trimmed',
    ).toContain('id: row.channelId, name: row.channel.trim()')
    expect(
      linesWith(pageSource, '.sort(').concat(linesWith(pageSource, '.reverse(')),
      'the screen sorts nothing: whatever order the payload arrives in is the order the picker shows',
    ).toEqual([])

    // The list rendered is the caller's override or the screen's supply, decided by ONE expression.
    expect(
      pageSource.slice(pageSource.indexOf('const channels =')),
      'override outranks supply, in one expression, at the one place the list is read',
    ).toContain('passedChannels.length > 0 ? passedChannels : supplied')
  })

  // Seat-authored, and the reason it exists: the pen's own P2a mutation (`setSupplied([])` where the
  // mapper call stands) reddens instrument leg 10 and this screen's behaviour while every other
  // surviving grep stays green. The read itself is the half a static render cannot observe at all, so
  // it is pinned here instead of being left to an option count that cannot express it.
  it('the screen reads the feed exactly once, through the api seam, and hand-reads no cache', () => {
    // One read path, and it is the shipped one.
    expect(pageSource, 'the api seam is imported, and that import is the only api door here').toContain(
      "import { loadFeed } from '../lib/api'",
    )
    expect(linesWith(pageSource, 'loadFeed('), 'exactly one call site in the screen').toHaveLength(1)

    // The read sits inside the supply effect, behind the guard that lets a caller's override skip it.
    expect(pageSource, 'the supply is held in a named state slot').toContain(
      'const [supplied, setSupplied] = useState<ChannelOption[]>([])',
    )
    const effectAt = pageSource.indexOf('useEffect(() => {\n    if (passedChannels.length > 0) return')
    expect(effectAt, 'the read is guarded: a passed override skips the read entirely').toBeGreaterThan(-1)
    const effect = pageSource.slice(effectAt, pageSource.indexOf('}, [passedChannels])', effectAt))
    expect(effect, 'the single loadFeed call lives inside that guarded effect').toContain('loadFeed(')
    expect(effect, 'and its rows go through the mapper, never straight into the select').toContain('channelOptions(')
    expect(effect, 'the result is stored, not rendered out of a closure').toContain('setSupplied(')
    expect(effect, 'and leaving the route strands no write behind a resolved read').toContain('alive')

    // No second door to the payload: no cache hand-read, no platform network species, no origin.
    expect(pageSource, 'the cache is reached through the ladder, never read here').not.toContain('feedStore')
    expect(pageSource, 'the screen opens no request of its own').not.toMatch(
      /\bfetch[(]|XMLHttpRequest|WebSocket|EventSource|sendBeacon/,
    )
    expect(pageSource, 'no origin literal anywhere in the screen').not.toContain('://')

    // Changed with the channel-filter fix: the feed screen now READS the pin (it never writes it).
    expect(feedSource, 'the feed reads the pin through the store').toContain('getSettings().channelPick')
    expect(feedSource.includes('updateSettings'), 'the feed never writes the pin').toBe(false)
    expect(feedSource.match(/<select/g) ?? [], 'no select in the feed: the picker lives HERE only').toHaveLength(0)
  })
})
