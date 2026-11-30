// THE SETTINGS ENTRY, graded (B51).
//
// E10 RED-2, on the record: the settings screen has existed since B41 and the feed carried ZERO
// anchors, so no amount of scrolling or tapping reached it. This file holds the entry to the two
// things that fix that: it is a real anchor (the byte-class E10 counted), and its target is the
// path the shipped route table already mounts. Four legs, the four titles the card pins, plus one
// the seat added because the row that carries the entry DECLINES pointer events for its children --
// an anchor that never receives a tap is E10's bug wearing a class attribute.
//
// The witness is `renderToStaticMarkup` of the REAL page under the shipped `MemoryRouter`, the
// species `tests/reel-states.test.tsx` (B43) already ships: vitest node env, no DOM environment
// installed (D-14/B31 owns that door), effects never run, the queue starts EMPTY, so nothing
// fetches, no tile renders and no player mounts -- the shell, its header and the floating control
// row are all that exist. Two consequences are used on purpose and named where they are used:
//  * an anchor census over that markup is a census over the WHOLE screen, so an entry relocated
//    into the per-tile region (or into B50's mount window) disappears from it entirely;
//  * `MemoryRouter` renders `href="/settings"`. The shipped table uses `createHashRouter`, so the
//    live document shows `#/settings`; this file proves the PATH and the router kind, and leaves the
//    rendered hash prefix to the device leg. What is NOT claimed anywhere here: a tap, a transition,
//    or a focus ring.

import { readdirSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MemoryRouter } from 'react-router-dom'

import FeedPage from '../src/pages/FeedPage'
import { MESSAGES, t } from '../src/i18n/messages'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const pageSource = read('../src/pages/FeedPage.tsx')
const routesSource = read('../src/routes.tsx')

/** Every file under `src/`, repo-relative, whatever its extension (the B43 census species). */
function srcFiles(root = fileURLToPath(new URL('../src/', import.meta.url))): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`],
    )
  return walk(root).map((abs) => `src/${relative(root, abs)}`)
}

/** The feed screen as a string: the page itself, at the empty queue it starts on. */
function feedMarkup(): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={['/']}>
      <FeedPage />
    </MemoryRouter>,
  )
}

/** The one anchor in a markup string, tag to tag, or null when there is none. */
function onlyAnchor(html: string): string {
  const anchors = html.match(/<a\s[\s\S]*?<\/a>/g) ?? []
  expect(anchors, 'exactly one anchor to inspect').toHaveLength(1)
  return anchors[0]
}

/** The page's own Link block, `<Link` to `</Link>`, from source rather than from markup. */
function linkBlock(): string {
  const from = pageSource.indexOf('<Link')
  expect(from, 'the page carries a Link element').toBeGreaterThan(-1)
  return pageSource.slice(from, pageSource.indexOf('</Link>', from))
}

const ROUTE_PATHS = [...routesSource.matchAll(/path:\s*'([^']*)'/g)].map((m) => m[1])

describe('the settings entry: one anchor, the shipped pair, the route the table already mounts', () => {
  it('the feed screen renders the entry as a real anchor carrying the settings path', () => {
    const html = feedMarkup()
    const anchor = onlyAnchor(html)

    // E10 counted zero of this byte-class on the feed. It is an anchor, not a button and not a
    // clickable div, and it names the path rather than an index into some state flag.
    expect(anchor.startsWith('<a '), 'the entry is an anchor element').toBe(true)
    expect(anchor, 'the entry is not smuggled inside a button').not.toContain('<button')
    expect(anchor).toContain('href="/settings"')

    // MemoryRouter renders the plain path; the shipped table is a hash router. Both halves of that
    // sentence are pinned here so the pairing cannot be silently swapped by a later card.
    expect(routesSource, 'the shipped table is the hash router (B11), so the live href is hash-prefixed').toContain(
      'createHashRouter',
    )

    // A reader who cannot see English still knows what this control is: the anchor carries the
    // catalog pair, the Arabic half inside a directioned span, exactly like every other Label.
    expect(anchor, 'the English half of the shipped pair').toContain(MESSAGES.settings.en)
    expect(anchor, 'the Arabic half of the shipped pair').toContain(MESSAGES.settings.ar)
    expect(anchor, 'the RTL half is directioned').toContain('dir="rtl"')
    expect(
      anchor.indexOf(MESSAGES.settings.en) < anchor.indexOf(MESSAGES.settings.ar),
      'the pair reads language-then-language, the Label order',
    ).toBe(true)
    expect(
      /class="[^"]*(^|\s)(left|right)-|text-left|text-right/.test(anchor),
      'the entry carries no physical left/right bytes: RTL mirrors it by construction',
    ).toBe(false)
  })

  it('the entry census is exactly one anchor in the whole feed screen', () => {
    const html = feedMarkup()

    // One anchor on the rendered screen, and it is the one that names the route.
    expect(html.match(/<a\s/g) ?? [], 'one anchor, whatever the screen grows').toHaveLength(1)
    expect(html.match(/href="\/settings"/g) ?? [], 'one route target').toHaveLength(1)
    // The refresh control is still the page's only button: the entry did not arrive as a second one.
    expect(html.match(/<button/g) ?? [], 'the entry is not a button').toHaveLength(1)

    // The same census in the page's own bytes, so a second entry cannot hide behind a conditional.
    expect(pageSource.match(/<Link/g) ?? [], 'exactly one Link element').toHaveLength(1)
    expect(pageSource.match(/to="/g) ?? [], 'and it is the only route target in the file').toHaveLength(1)
    expect(
      pageSource.split('\n').filter((line) => line.includes('/settings')),
      'exactly one line of the page names the settings route -- a second means a second target',
    ).toHaveLength(1)

    // The witness renders ZERO tiles (empty queue, effects never run), so an entry relocated into
    // the tile array -- or under B50's mount window, where it would appear and vanish as the reader
    // swipes -- would not be in this markup at all. Its presence here is the reachability claim:
    // one anchor, outside the per-tile region, at every cursor because no cursor can hide it.
    expect(html, 'the rendered shell carries no player: the entry is not per-tile chrome').not.toContain(
      '<iframe',
    )
    expect(html.match(/<article/g) ?? [], 'no tile rendered at the empty queue').toHaveLength(0)
  })

  it('the entry label rides the shipped settings pair and the page adds no new copy', () => {
    const anchor = onlyAnchor(feedMarkup())
    const inner = anchor.replace(/^<a\s[^>]*>/, '').replace(/<\/a>$/, '')

    // BYTE equality against the catalog, both halves, in the Label's own shape. This is what
    // "never retyped" means when anyone can check it (the golden test's method).
    expect(inner, 'the anchor text is the shipped pair, byte for byte').toBe(
      `${MESSAGES.settings.en} <span dir="rtl">/ ${MESSAGES.settings.ar}</span>`,
    )
    expect(inner, 'and it is what t() yields for that key in both languages').toContain(t('settings', 'en'))
    expect(inner).toContain(t('settings', 'ar'))

    // The word belongs to ONE catalog key: a fresh near-duplicate key would own the same bytes.
    expect(
      Object.entries(MESSAGES)
        .filter(([, value]) => value.ar === MESSAGES.settings.ar)
        .map(([key]) => key),
      'exactly one catalog key carries this Arabic word, and it is the shipped one',
    ).toEqual(['settings'])
    expect(
      srcFiles()
        .filter((file) => read(`../${file}`).includes(MESSAGES.settings.ar))
        .sort(),
      'the Arabic half lives in the catalog and nowhere else in src/',
    ).toEqual(['src/i18n/messages.ts'])

    // The page gains a key NAME and zero bytes of copy: no Arabic in this file, no typed English
    // either (the instrument pins the Arabic half with its zero-Arabic leg and is BLIND to the
    // English one, so this is the leg that reddens a copy pasted into an aria-label), and every key
    // it names through a Label exists in the catalog.
    expect(
      /[\u0600-\u06FF]/.test(pageSource),
      'no Arabic bytes in the page: the AR half arrives through t() only',
    ).toBe(false)
    expect(
      /(^|[^A-Za-z])Settings([^A-Za-z]|$)/.test(pageSource),
      'the English word is typed nowhere in the page: it names the key `settings`, not the copy',
    ).toBe(false)
    const keys = [...pageSource.matchAll(/<Label k="([a-zA-Z]+)" \/>/g)].map((m) => m[1])
    expect(keys, 'the page labels with named catalog keys, settings among them').toContain('settings')
    expect(
      keys.filter((key) => !(key in MESSAGES)),
      'every key the page labels with exists in the catalog',
    ).toEqual([])
    expect(pageSource, 'the entry labels through the page\u2019s own Label component').toContain(
      '<Label k="settings" />',
    )
  })

  it('the entry points at the settings route the shipped route table already mounts', () => {
    // The table owns the path: read it out of routes.tsx rather than repeating a literal here.
    expect(ROUTE_PATHS, 'the shipped table mounts the feed and the settings screen').toEqual(['/', '/settings'])
    const at = routesSource.indexOf("path: '/settings'")
    expect(at, 'the settings path is a route, not a state flag').toBeGreaterThan(-1)
    expect(
      routesSource.slice(at, at + 120),
      'and the route mounts B41\u2019s screen',
    ).toContain('<SettingsPage />')

    // The page asks for exactly that path -- cross-file equality, the strongest binding available
    // while routes.tsx stays HELD and cannot grow an exported constant.
    const target = (pageSource.match(/to="([^"]+)"/) ?? [])[1]
    expect(target, 'the entry carries a route target').toBeTruthy()
    expect(target, 'the entry target IS the route the table mounts').toBe('/settings')
    expect(
      ROUTE_PATHS.filter((path) => path !== '/'),
      'one non-root route, and the entry names it',
    ).toEqual([target])

    // The rendered anchor agrees with both of them.
    expect(onlyAnchor(feedMarkup()), 'the live anchor href is the table path').toContain(`href="${target}"`)
    expect(linkBlock(), 'the page\u2019s Link block is the one that carries the target').toContain(
      `to="${target}"`,
    )
    expect(
      routesSource.match(/<SettingsPage \/>/g) ?? [],
      'the settings screen is mounted exactly once',
    ).toHaveLength(1)
  })

  // Seat-authored, and the reason it exists: the floating row is `pointer-events-none` and each
  // control takes its own events back. An entry that inherits the row's refusal renders an anchor
  // E10 could count and still never reach on the touch screen it crashed on -- the fix would be
  // graded green and the bug would stand. No instrument leg reads that class.
  it('the entry takes its own pointer events because the row that carries it declines them', () => {
    const rowLine = pageSource
      .split('\n')
      .find((line) => line.includes('absolute inset-x-0 top-0 z-30 flex justify-end'))
    expect(rowLine, 'the entry joined the page\u2019s existing floating row').toBeTruthy()
    expect(rowLine, 'the row refuses pointer events to its box').toContain('pointer-events-none')

    const from = pageSource.indexOf(rowLine as string)
    const through = pageSource.indexOf('</div>', pageSource.indexOf('</Link>', from))
    const row = pageSource.slice(from, through)
    const controls = (row.match(/<Link|<button/g) ?? []).length
    expect(controls, 'two controls ride that row: the entry and the refresh').toBe(2)
    expect(
      (row.match(/pointer-events-auto/g) ?? []).length,
      'every control in a refusing row takes its own events back, entry included',
    ).toBe(controls)
    expect(linkBlock(), 'named again because it is the leg that bites: the entry itself').toContain(
      'pointer-events-auto',
    )
    expect(onlyAnchor(feedMarkup()), 'and the class survives to the rendered anchor').toContain(
      'pointer-events-auto',
    )
  })
})
