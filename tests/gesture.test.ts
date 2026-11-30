// THE GESTURE REGIME, graded (B56, ORDERS-2026-11-30 §3).
//
// Swipe LEFT opens the settings screen; swipe RIGHT goes back. What this file holds the app to:
//   * ONE exported decision answers "which way did that drag go?", and it answers with one of three
//     words -- never a fourth, never a step of the cursor, never a second player;
//   * a horizontal swipe NEVER pages a clip and NEVER reaches a player: the absence legs below read
//     the handler's own body, sliced the way the card's instrument slices it;
//   * the VERTICAL question is asked FIRST, so a pull-down refresh can never be swallowed by a route;
//   * the two doors are EXCLUSIVE: the feed names the one mounted path, the settings screen only ever
//     steps back, and neither screen opens itself;
//   * the route stays mounted in exactly one place -- `src/routes.tsx` -- which is B11's hash law.
//
// WITNESS SHAPE, and its honest limit. QA's shell-leg rule (her `f2f57d7`, embedded at this card's
// freeze) is that a rendered census either SEEDS DATA or NAMES ITS SHELL SCOPE, and the freeze rules
// this file PURE-UNIT + SOURCE-READ ONLY: ZERO renders. So every leg below either fires the exported
// decision at real arguments (that arithmetic is fully graded, and only that arithmetic) or reads the
// bytes that wire it (that wiring is shape, not behaviour). What is NOT graded anywhere here, named so
// nobody reads it as graded: a real touch event, a real history step, and the Android system-back,
// which is E12's named leg ("swipe right OR system back closes settings") -- no leg here pretends a
// WebView's hash history was stepped.
//
// `tests/gesture.test.ts` is a `.ts` file: JSX is not legal in it, and nothing here renders.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { isSettingsSwipe } from '../src/pages/FeedPage'

/** The whole answer set the decision is allowed to produce. */
type Answer = 'open' | 'close' | 'none'

const ANSWERS: Answer[] = ['open', 'close', 'none']

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const feedSource = read('../src/pages/FeedPage.tsx')
const settingsSource = read('../src/pages/SettingsPage.tsx')
const routesSource = read('../src/routes.tsx')

/** The handler's own bytes: opener line to the closing brace at the opener's own indentation. */
function bodyOf(source: string, opener: string): string {
  const lines = source.split('\n')
  const opens = lines.map((line) => line.includes(opener)).indexOf(true)
  expect(opens, `the slice opens at its pinned line: ${opener}`).toBeGreaterThan(-1)
  const line = lines[opens]
  const indent = line.slice(0, line.length - line.trimStart().length)
  const closes = lines.findIndex((one, at) => at > opens && one === `${indent}}`)
  expect(closes, 'and that block closes at the indentation it opened at').toBeGreaterThan(opens)
  return lines.slice(opens, closes + 1).join('\n')
}

/** The feed screen's gesture handler -- the same slice the instrument's absence legs run. */
function feedHandler(): string {
  return bodyOf(feedSource, 'const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {')
}

/** Every occurrence of a literal, not every line carrying one (NOTE-1's counting). */
function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

/**
 * The named threshold the instrument pins whole-line in the page (`const SWIPE_SIDE_PX = 50`).
 * Repeated ON PURPOSE, as at B50: a moved threshold must fail HERE, not move both sides together.
 */
const SIDE = 50

describe('the sideways decision: one word, three answers, no other effect', () => {
  it('the named threshold is a threshold: one pixel short is not a swipe, exactly on it is', () => {
    expect(isSettingsSwipe(-SIDE, 0), 'exactly the named distance to the LEFT opens').toBe('open')
    expect(isSettingsSwipe(SIDE, 0), 'exactly the named distance to the RIGHT closes').toBe('close')
    expect(isSettingsSwipe(-(SIDE - 1), 0), 'one pixel short going left is a drag, not a request').toBe('none')
    expect(isSettingsSwipe(SIDE - 1, 0), 'one pixel short going right is the same nothing').toBe('none')
    expect(isSettingsSwipe(-SIDE * 40, 0), 'and a long swipe left is the same request').toBe('open')
  })

  it('a sideways drag must dominate the vertical axis before it answers anything', () => {
    // The dominance ratio is 2:1 by the pinned guard: twice as far across as down, or the drag is
    // the scroller's business. Graded on both sides of the ratio, and on both directions.
    expect(isSettingsSwipe(60, 40), '60 across against 40 down is not twice, so it is not a request').toBe('none')
    expect(isSettingsSwipe(120, 40), '120 against 40 is 3:1, and that is a swipe right').toBe('close')
    expect(isSettingsSwipe(-120, 40), 'the same magnitude the other way is a swipe left').toBe('open')
    expect(isSettingsSwipe(2 * 40, 40), 'exactly twice the vertical travel counts').toBe('close')
    expect(isSettingsSwipe(2 * 40 - 1, 40), 'one pixel under twice does not').toBe('none')
  })

  it('left opens and right closes, and the two are never each other', () => {
    const left = isSettingsSwipe(-400, 0)
    const right = isSettingsSwipe(400, 0)
    expect(left, 'a clear swipe left is the opening answer').toBe('open')
    expect(right, 'a clear swipe right is the closing answer').toBe('close')
    expect(left, 'and the two answers are not the same word').not.toBe(right)
  })

  it('a tap, a still finger and a purely vertical drag all answer none', () => {
    expect(isSettingsSwipe(0, 0), 'a tap is not a drag').toBe('none')
    expect(isSettingsSwipe(0, 600), 'a long pull straight down belongs to the scroller').toBe('none')
    expect(isSettingsSwipe(0, -600), 'a fling straight up is a page, not a route').toBe('none')
    expect(isSettingsSwipe(3, 400), 'a diagonal that never clears the threshold is nothing').toBe('none')
    expect(isSettingsSwipe(-2, -2), 'and a jitter is nothing').toBe('none')
  })

  it('the answer is always exactly one of the three named words, across a grid', () => {
    const seen = new Set<string>()
    for (const dx of [-2000, -SIDE, -(SIDE - 1), -1, 0, 1, SIDE - 1, SIDE, 2000]) {
      for (const dy of [-2000, -400, -1, 0, 1, 400, 2000]) {
        const answer = isSettingsSwipe(dx, dy)
        expect(ANSWERS, `the answer for dx=${dx} dy=${dy} is a named word`).toContain(answer)
        seen.add(answer)
      }
    }
    expect([...seen].sort(), 'and all three words are reachable').toEqual(['close', 'none', 'open'])
  })

  it('a vertical-dominant drag NEVER routes, at any distance a reader can manage', () => {
    // This is the order's "horizontal swipes NEVER page vertically and NEVER start a second
    // playback" read from the other side: anything the vertical axis dominates answers `none`, so
    // there is no drag length at which paging and routing could both claim the same gesture.
    for (const dy of [10, 120, 900, 6000, -120, -900]) {
      for (let dx = -3000; dx <= 3000; dx += 75) {
        if (Math.abs(dx) >= 2 * Math.abs(dy)) continue
        expect(isSettingsSwipe(dx, dy), `dx=${dx} against dy=${dy} is dominated by the axis`).toBe('none')
      }
    }
  })

  it('the decision has ONE home, and no second classifier exists in either screen', () => {
    expect(
      occurrences(feedSource, 'export function isSettingsSwipe('),
      'the feed page defines it exactly once',
    ).toBe(1)
    expect(
      occurrences(settingsSource, 'function isSettingsSwipe'),
      'the settings screen defines no classifier of its own',
    ).toBe(0)
    expect(
      occurrences(settingsSource, "import { isSettingsSwipe } from './FeedPage'"),
      'it imports the one home, by byte',
    ).toBe(1)
    expect(
      occurrences(feedSource, 'const SWIPE_SIDE_PX = 50'),
      'the threshold is written once, whole-line, in the page that owns the decision',
    ).toBe(1)
  })

  it('the vertical question is asked first, so a refresh can never be swallowed by a route', () => {
    const body = feedHandler()
    const vertical = body.indexOf('isRefreshSwipe(touchStartIndex.current, dy)')
    const sideways = body.indexOf('isSettingsSwipe(dx, dy)')
    expect(vertical, 'the handler asks the refresh decision').toBeGreaterThan(-1)
    expect(sideways, 'and then the sideways decision').toBeGreaterThan(-1)
    expect(vertical, 'the vertical question comes FIRST in the handler').toBeLessThan(sideways)
  })

  it('the handler reaches the route and nothing else: no paging, no cursor, no player', () => {
    const body = feedHandler()
    expect(body, 'the opening answer takes the mounted path').toContain("navigate('/settings')")
    for (const token of [
      'setActiveIndex',
      'advancePast',
      'activeIndex +',
      'activeIndex -',
      'ReelPlayer',
      'isPlayerMounted',
      'setQueue',
      'scrollTo',
    ]) {
      expect(body, `the handler never touches ${token}`).not.toContain(token)
    }
    expect(
      occurrences(body, "navigate('/settings')"),
      'one route in the handler, and it is the mounted path',
    ).toBe(1)
  })

  it('the two doors are exclusive: the feed opens settings, the settings screen only steps back', () => {
    expect(
      occurrences(feedSource, "navigate('/settings')"),
      'the feed names the mounted path exactly once',
    ).toBe(1)
    expect(feedSource, 'and the feed never steps back -- a swipe down is not a page back').not.toContain(
      'navigate(-1)',
    )
    expect(occurrences(settingsSource, 'navigate(-1)'), 'the settings screen steps back once').toBe(1)
    expect(
      settingsSource,
      'and it never opens itself: no path is named there at all',
    ).not.toContain("navigate('/settings')")
    expect(
      occurrences(settingsSource, 'const navigate = useNavigate()'),
      'one navigator per screen, and this is the settings screen\'s',
    ).toBe(1)
  })

  it('the route stays mounted in ONE place, and no page builds a router', () => {
    expect(routesSource, 'the route tree mounts the settings path').toContain("path: '/settings'")
    expect(occurrences(routesSource, "'/settings'"), 'named there exactly once').toBe(1)
    expect(routesSource, 'the route tree consumes no navigator: it only mounts').not.toContain('useNavigate')
    expect(feedSource, 'the feed page builds no router of its own').not.toContain('createHashRouter')
    expect(settingsSource, 'nor does the settings screen').not.toContain('createHashRouter')
  })

  it('both screens carry their own touch pair, and neither takes a side door', () => {
    for (const [who, source] of [
      ['feed', feedSource],
      ['settings', settingsSource],
    ] as const) {
      expect(occurrences(source, 'onTouchStart={onTouchStart}'), `${who} wires one touch start`).toBe(1)
      expect(occurrences(source, 'onTouchEnd={onTouchEnd}'), `${who} wires one touch end`).toBe(1)
      expect(
        source,
        `${who} takes no route by handing an address to the browser itself`,
      ).not.toMatch(/location\.(hash|href|replace|assign)\s*=|window\.open\(|pushState\(/)
      expect(source, `${who} touches no browser-history object`).not.toMatch(
        /window\.history|history\.pushState|useLocation/,
      )
    }
  })
})
