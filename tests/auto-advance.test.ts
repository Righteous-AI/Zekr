/**
 * B59 — the END of a clip moves the reader, and exactly one door does it (ORDERS-2026-11-30 §4).
 *
 * The reason on record is a measured failure and not a style preference. E11's finding B: a reel
 * played to its end, the page's internal cursor advanced, and the watched `scrollTop` never moved
 * for +8.4 seconds -- an array that walked while the reader stayed exactly where they were. So this
 * file grades the shape of the ACT rather than the fact of a handler: the ask, the box moving, and
 * the cursor following, in that order, through ONE doorway shared with the failed-tile lever.
 *
 * WITNESS SHAPE, and its honest limit. This lane ships no DOM environment (D-14/B31 owns that door),
 * so nothing here mounts a component, subscribes an event, or scrolls a box. What is graded is (a)
 * the exported pure ask, fired at real numbers and swept over whole queues, and (b) the page's and
 * the player's own bytes: the subscription, the prop, the ONE call, the ORDER of the halves of the
 * act, and the four absences around them. What is NOT graded anywhere here, named so nobody reads it
 * as graded: whether a real YouTube iframe reports its ended state with the code this file reads;
 * whether the box really travels and lands inside the card's window; whether the incoming tile
 * shows the platform's own thumbnail until it is ready. Those are E12's device legs.
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { advanceMove } from '../src/pages/FeedPage'

const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')
const playerSource = readFileSync(new URL('../src/components/ReelPlayer.tsx', import.meta.url), 'utf8')

/** The doorway and the decoder, by their byte-pinned openers. */
const DOORWAY_OPENER = 'const advancePast = (index: number) => {'
const DECODER_OPENER = 'const onScroll = (event: UIEvent<HTMLDivElement>) => {'

/** Every occurrence of a literal, not every line carrying one (NOTE-1's counting law). */
function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

/** A block sliced from its byte-pinned opener to the closing brace at the opener's own indentation. */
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

/** The line numbers of a literal inside a slice, so an ORDER can be graded and not asserted. */
function at(source: string, needle: string): number {
  return source.indexOf(needle)
}

/**
 * A slice between two pinned lines, INCLUSIVE -- the same range shape the instrument's own awk
 * addresses use. `bodyOf` counts braces at the opening indentation, which is the wrong tool for an
 * object-literal member whose line ends in a comma, so the handler slices below use this instead.
 */
function between(source: string, openNeedle: string, closeNeedle: string): string {
  const lines = source.split('\n')
  const start = lines.findIndex((line) => line.includes(openNeedle))
  expect(start, `the slice opens at its pinned line: ${openNeedle}`).toBeGreaterThan(-1)
  const end = lines.findIndex((line, index) => index > start && line === closeNeedle)
  expect(end, `and closes at its pinned line: ${closeNeedle}`).toBeGreaterThan(start)
  return lines.slice(start, end + 1).join('\n')
}

/**
 * The page's OWN `next` computation, mirrored ON PURPOSE (the step mirror in strict-snap is the
 * precedent): the pure ask is only ever asked with a clamped next, and a sweep that passed an
 * unclamped number would grade a shape the page never produces. If the two ever disagree, the page
 * is wrong.
 */
function askAt(index: number, current: number, queueLength: number, settled: boolean): boolean {
  const next = Math.min(index + 1, Math.max(queueLength - 1, 0))
  return advanceMove(index, current, next, settled)
}

/** Queue lengths with work for the tail clamp: a short one, a long one, and one tile. */
const LENGTHS = [1, 8, 40, 240]

describe('the END signal: subscribed once, named once, and silent about the player', () => {
  it('the state report is declared once on the type and subscribed once at the one player site', () => {
    expect(occurrences(playerSource, 'onStateChange'), 'declaration plus subscription, nothing else').toBe(2)
    expect(occurrences(playerSource, 'new YT.Player('), 'there is exactly one place a player is built').toBe(1)
    expect(
      playerSource.slice(at(playerSource, 'events: {'), at(playerSource, 'onError: () => setFailed(true)')),
      'the subscription lives inside the ONE events object, at the one build site',
    ).toContain('onStateChange: (event) => {')
  })

  it('the ENDED code is named beside its sibling, and no bare zero is compared anywhere in the file', () => {
    expect(occurrences(playerSource, 'STATE_ENDED'), 'a name, declared once and read once').toBe(2)
    expect(
      playerSource,
      'the file never compares a bare zero: the code is reached only through the name',
    ).not.toContain('=== 0')
    // Native-controls branch: our own play/pause button is gone, so the state code is read one time fewer.
    expect(occurrences(playerSource, 'STATE_PLAYING'), 'the sibling: declared once, used by the player and the grace timer').toBe(3)
    expect(
      playerSource,
      'the comparison line is the pinned one',
    ).toContain('if (event.data === STATE_ENDED) endedRef.current()')
  })

  it('the handler reaches for no method of the player: an end is a REQUEST, and the page decides', () => {
    const handler = between(playerSource, 'onStateChange: (event) => {', '          },')
    for (const method of ['playVideo', 'pauseVideo', 'unMute', 'mute', 'destroy', 'getPlayerState', 'playerRef']) {
      expect(handler, `the end handler never touches ${method}`).not.toContain(method)
    }
    expect(occurrences(handler, 'endedRef.current()'), 'it tells the page, once').toBe(1)
  })

  it('the report is kept fresh exactly as the skip lever is, because it is subscribed only once', () => {
    expect(playerSource, 'a ref, not the stale prop, answers the callback').toContain('  const endedRef = useRef(onEnded)')
    expect(playerSource, 'and the ref is refreshed whenever the page re-renders').toContain('    endedRef.current = onEnded')
    expect(occurrences(playerSource, 'endedRef'), 'declaration, refresh, report: three, no more').toBe(3)
    expect(occurrences(playerSource, 'onEnded'), 'prop type, destructure, ref, refresh, dependency list').toBe(5)
    expect(
      playerSource.slice(at(playerSource, 'endedRef.current = onEnded')),
      'the refresh effect lists the prop as the dependency it is',
    ).toMatch(/^[\s\S]{0,40}\}, \[onEnded\]\)/)
  })
})

describe('advanceMove: the one ask the doorway accepts', () => {
  it('the cursor tile with somewhere to go is the ONLY shape that answers yes', () => {
    expect(advanceMove(3, 3, 4, true), 'the cursor, and a next that is not itself').toBe(true)
    expect(advanceMove(3, 5, 4, true), 'a tile that is not the cursor never yanks the reader').toBe(false)
    expect(advanceMove(3, 3, 3, true), 'the last tile of the queue has no next to step into').toBe(false)
    expect(advanceMove(0, 0, 1, true), 'the first tile of a real queue may ask').toBe(true)
    expect(advanceMove(5, 3, 6, true), 'an off-screen lookahead tile whose clip ended moves nobody').toBe(false)
  })

  it('over a whole queue, exactly one ask answers per cursor -- and the tail cursor answers none', () => {
    for (const length of LENGTHS) {
      const cursors = [...new Set([0, 1, Math.floor(length / 2), length - 1])].filter(
        (index) => index >= 0 && index < length,
      )
      expect(cursors.length, `every cursor of a ${length}-tile queue is in range`).toBeGreaterThan(0)
      for (const current of cursors) {
        const yes = Array.from({ length }, (_, index) => index).filter((index) => askAt(index, current, length, true))
        if (current === length - 1) {
          expect(yes, `cursor ${current} of ${length}: the last tile refuses, so no ask moves`).toHaveLength(0)
        } else {
          expect(yes, `cursor ${current} of ${length}: exactly one ask answers`).toEqual([current])
        }
      }
    }
  })

  it('an unsettled snap refuses EVERY ask: the whole table answers zero moves', () => {
    // B61's third refusal, and the honest price that comes with it: the END report answers ONCE,
    // so a step refused mid-fling is a step LOST -- the reader sits on the finished clip until a
    // hand moves them. Nothing here queues or retries, and that is the ruled outcome, not a gap.
    expect(advanceMove(3, 3, 4, false), 'the cursor, somewhere to go, mid-fling').toBe(false)
    expect(advanceMove(3, 3, 4, true), 'the same three numbers once the snap has settled').toBe(true)
    for (const length of LENGTHS) {
      const cursors = [...new Set([0, 1, Math.floor(length / 2), length - 1])].filter(
        (index) => index >= 0 && index < length,
      )
      for (const current of cursors) {
        const moving = Array.from({ length }, (_, index) => index).filter((index) =>
          askAt(index, current, length, false),
        )
        expect(moving, `an unsettled cursor ${current} of ${length} moves NO tile`).toHaveLength(0)
      }
    }
  })

  it('the ask is a decision and not an act: its body is one expression and touches nothing', () => {
    const ask = bodyOf(pageSource, 'export function advanceMove(index: number, current: number, next: number, settled: boolean): boolean {')
    expect(occurrences(ask, 'return'), 'one return, no branch, no side effect').toBe(1)
    for (const banned of ['setActiveIndex', 'setQueue', 'scrollTo(', 'scrollerRef', 'growIfNeeded', 'setTimeout']) {
      expect(ask, `the pure ask never touches ${banned}`).not.toContain(banned)
    }
    for (const marker of ['/*', '*/']) {
      expect(ask, `the ask is not silenced behind a block marker: ${marker} never appears in it`).not.toContain(
        marker,
      )
    }
    expect(occurrences(pageSource, 'advanceMove'), 'defined once, asked once').toBe(2)
  })
})

describe('the doorway: the ask, then the BOX, then the cursor -- through one call', () => {
  const doorway = bodyOf(pageSource, DOORWAY_OPENER)

  it('the page owns ONE scroll call in the whole file, and it is the box own smooth motion', () => {
    expect(occurrences(pageSource, 'scrollTo('), 'one call, spelled once, in the whole page').toBe(1)
    expect(occurrences(doorway, 'scrollTo('), 'and it is inside the doorway, nowhere else in it').toBe(1)
    expect(occurrences(pageSource, "behavior: 'smooth'"), 'the motion is the box own, requested once').toBe(1)
    expect(
      pageSource,
      'the call is the line the instrument pins whole-line',
    ).toContain("        scroller.scrollTo({ top: targetPx, behavior: 'smooth' })")
  })

  it('E11 finding B, as a leg: the box is moved BEFORE the cursor is commanded', () => {
    const move = at(doorway, 'scrollTo(')
    const cursor = at(doorway, 'setActiveIndex((current')
    expect(move, 'the doorway moves the box').toBeGreaterThan(-1)
    expect(cursor, 'the doorway commands the cursor').toBeGreaterThan(-1)
    expect(move, 'the box goes FIRST: a cursor that moves alone is the E11 bug re-injected').toBeLessThan(cursor)
    expect(occurrences(doorway, 'setActiveIndex((current'), 'one cursor command, and it follows the move').toBe(1)
    // Z6's datum: the instrument counts the cursor COMMAND and orders it, but never reads the VALUE
    // handed to it, so a doorway that jumped TWO tiles satisfied every one of those legs and my own
    // sweep (which grades the ask, not the doorway) stayed green. The arithmetic is pinned here.
    expect(
      occurrences(pageSource, 'setActiveIndex((current) => (current === index ? next : current))'),
      'the cursor is commanded to THE NEXT and nothing else: one tile, whole, no arithmetic on it',
    ).toBe(1)
    // ...and the WHOLE line that carries the command, so a cursor aimed at `next + 1` cannot pass
    // by keeping the pinned prefix. The doorway's own `index + 1` lives in the clamped `next` above,
    // which is the ONE place a step is computed here, and is graded by the target legs instead.
    const cursorLine = doorway
      .split('\n')
      .find((line) => line.includes('setActiveIndex((current'))
    expect(cursorLine, 'the cursor command is ONE line, and it is the pinned one').toBe(
      '        setActiveIndex((current) => (current === index ? next : current))',
    )
  })

  it('the ask is the GUARD of the whole act: a refused ask commands neither box nor cursor', () => {
    // The guarantee is not an early `return` in this shape -- it is NESTING. The ask opens the one
    // block the act lives in, so a refusal reaches none of the three things a refusal must not do.
    expect(
      doorway,
      'the ask opens the block, spelled as a guard and not read into a variable',
    ).toContain('    if (advanceMove(index, activeIndex, next, settled)) {')
    expect(occurrences(doorway, 'advanceMove('), 'the doorway asks ONCE').toBe(1)
    const asked = bodyOf(doorway, '    if (advanceMove(index, activeIndex, next, settled)) {')
    expect(occurrences(asked, 'scrollTo('), 'the ONE call is inside the ask').toBe(1)
    expect(occurrences(asked, 'setActiveIndex((current'), 'the cursor command is inside the ask').toBe(1)
    expect(occurrences(asked, 'growIfNeeded(next)'), 'and so is the tail request').toBe(1)
    expect(
      occurrences(doorway.slice(0, at(doorway, 'if (advanceMove(')), 'scrollTo('),
      'nothing before the ask moves the box',
    ).toBe(0)
  })

  it('the doorway asks the page settle answer by NAME, once, in call-argument position', () => {
    expect(
      doorway,
      'the ask line is the one the instrument pins whole-line',
    ).toContain('    if (advanceMove(index, activeIndex, next, settled)) {')
    expect(
      occurrences(doorway, ', settled)'),
      'the fourth input is the page state itself, handed exactly once, in argument position',
    ).toBe(1)
    // Z6's VALUE class, paid at this door: pinning the WHOLE ask line is what grades WHICH value
    // rides the fourth slot. A door that fed the ask a literal, a stale copy, or a re-derivation
    // loses this line and the instrument's ORDER leg together -- presence alone never told them apart.
    expect(
      doorway
        .split('\n')
        .find((line) => line.trimStart().startsWith('if (advanceMove(')),
      'the ask is ONE line and its fourth argument is the state, spelled as the state',
    ).toBe('    if (advanceMove(index, activeIndex, next, settled)) {')
    for (const token of [
      'const settled',
      'let settled',
      'settled =',
      'snapped',
      'scrollTop',
      'Date.now',
      'performance.now',
      'new Date',
      'touchStartY',
      'touchStartX',
      'event.touches',
    ]) {
      expect(doorway, `the door copies nothing and re-derives nothing: ${token} never appears in it`).not.toContain(
        token,
      )
    }
    // M5's datum, fired at my own commit BEFORE this report: every grep-class wall over this door
    // -- the instrument's whole-line pin, its order leg, its call-argument census, and the find()
    // just above -- is satisfied by INERT bytes. I planted the pinned ask line inside a block comment
    // with a live `if (next !== index)` doing the acting, and the whole 280-leg chain plus this suite
    // read it green. Two walls close that shape here, in this file, because the instrument cannot see
    // nesting: a block marker never appears in the door (its comments are `//`-only), and the ask is
    // the FIRST `if (` the door writes. Silence the ask either way and both redder than green.
    for (const marker of ['/*', '*/']) {
      expect(
        doorway,
        `the ask cannot be silenced inside a block comment: ${marker} never appears in the doorway`,
      ).not.toContain(marker)
    }
    expect(occurrences(doorway, 'if ('), 'three gates in the door: the ask, the element, the step').toBe(3)
    expect(
      doorway
        .split('\n')
        .find((line) => line.includes('if (')),
      'the ask is the FIRST gate the door writes: nothing acts before the answer is given',
    ).toBe('    if (advanceMove(index, activeIndex, next, settled)) {')
    expect(occurrences(pageSource, 'useState'), 'nine states in the page, and this card adds none').toBe(9)
  })

  it('the target is the step times the tile, measured by the IDENTICAL expression the decoder uses', () => {
    expect(occurrences(pageSource, 'const targetPx = next * step'), 'one spelling of the target').toBe(1)
    expect(occurrences(pageSource, 'next * step'), 'the step is multiplied once').toBe(1)
    expect(
      occurrences(pageSource, 'const step = scroller.firstElementChild?.clientHeight ?? 0'),
      'two consumers, ONE spelling of the step -- a doorway with its own step law is a second law',
    ).toBe(2)
    expect(occurrences(pageSource, 'if (step <= 0) return'), 'the same guard, restated, never a new shape').toBe(2)
    expect(occurrences(pageSource, 'targetPx'), 'named once, handed to the call once').toBe(2)
  })

  it('the doorway commands no lifecycle, no sound, no clock, and never reads the offset back', () => {
    for (const token of ['setSettled', 'setLeavingIndex', 'isPlayerMounted']) {
      expect(doorway, `the doorway never touches the lifecycle word ${token}`).not.toContain(token)
    }
    for (const token of ['playVideo', 'pauseVideo', '.pause(']) {
      expect(doorway, `the doorway never touches the sound word ${token}`).not.toContain(token)
    }
    for (const token of ['setTimeout', 'setInterval', 'requestAnimationFrame']) {
      expect(doorway, `the doorway schedules nothing: ${token} never appears in it`).not.toContain(token)
    }
    expect(doorway, 'the advance borrows the ELEMENT and never a second read of the offset').not.toContain('scrollTop')
    expect(occurrences(pageSource, 'scrollTop'), 'the page still reads its offset exactly once').toBe(1)
    expect(occurrences(pageSource, 'scrollerRef'), 'declaration, one element, one read of the ref').toBe(3)
  })

  it('the B57 decoder law survives the advance: the same one reader answers who is in view', () => {
    const decoder = bodyOf(pageSource, DECODER_OPENER)
    expect(occurrences(decoder, 'scrollTop'), 'the decoder keeps the single offset read').toBe(1)
    expect(
      decoder,
      'the settle answer is still derived from that one read, inside the decoder',
    ).toContain('const snapped = Math.abs(offsetPx - index * step) < 1')
    expect(occurrences(pageSource, 'scroll-behavior'), 'no CSS behaviour: smoothness here is a JS option').toBe(0)
  })
})

describe('one doorway, two doors -- and nothing else leaves a tile behind', () => {
  it('both doors hand the SAME index to the SAME function, spelled once each', () => {
    expect(pageSource).toContain('                  onEnded={() => advancePast(index)}')
    expect(pageSource).toContain('                  onSkip={() => advancePast(index)}')
    expect(occurrences(pageSource, 'onEnded={'), 'the END door is wired once').toBe(1)
    expect(occurrences(pageSource, 'onSkip={'), 'the failed-tile door is wired once').toBe(1)
    expect(occurrences(pageSource, 'advancePast'), 'declaration plus two doors: three, so no second path exists').toBe(3)
  })

  it('the dwell that arms the failed door is the B43 constant, name and value unmoved', () => {
    expect(playerSource, 'the constant, whole-line, with its value').toContain('export const AUTO_SKIP_MS = 2000')
    expect(playerSource, 'and the wait is still a schedule, not a copy of the number').toContain('return scheduleFailedSkip(')
    expect(occurrences(playerSource, 'scheduleFailedSkip'), 'declared once, armed once').toBe(2)
  })

  it('the player commands no cursor: the END report travels only through the doorway', () => {
    expect(playerSource, 'the player never commands the page cursor').not.toContain('setActiveIndex')
    expect(occurrences(playerSource, 'advancePast'), 'the player names no advance path of its own').toBe(0)
    const opened = at(pageSource, '<ReelPlayer')
    const element = pageSource.slice(opened, pageSource.indexOf('/>', opened))
    expect(element.length, 'the element slice is the element, not an empty gap').toBeGreaterThan(0)
    expect(element, 'the element carries the two doors and no cursor command').not.toContain('setActiveIndex')
    expect(occurrences(element, 'advancePast(index)'), 'both doors, and only the two doors').toBe(2)
  })

  it('the tail request survives inside the doorway, once', () => {
    expect(occurrences(bodyOf(pageSource, DOORWAY_OPENER), 'growIfNeeded(next)'), 'the doorway still asks the tail for a batch').toBe(1)
    expect(occurrences(bodyOf(pageSource, DECODER_OPENER), 'growIfNeeded(index)'), 'and the decoder still asks its own').toBe(1)
  })
})

describe('the survivors this card rides and must not move', () => {
  it('the mount window still bounds the players the advance leaves alive', () => {
    expect(pageSource).toContain('const MOUNT_WINDOW = 2')
    expect(pageSource).toContain('  return Math.abs(index - activeIndex) <= MOUNT_WINDOW')
    expect(occurrences(pageSource, 'isPlayerMounted'), 'decision plus gate, unmoved').toBe(2)
  })

  it('the B58 word still decides sound: the advance commands none of it', () => {
    expect(
      pageSource,
      'the one permission line is byte-identical to the one B58 landed',
    ).toContain('                  permission={playbackPermissionFor(index, activeIndex, leavingIndex, settled)}')
    expect(occurrences(pageSource, 'permission={'), 'the word is handed once, still').toBe(1)
    expect(occurrences(pageSource, 'playVideo'), 'the page owns no sound byte at all').toBe(0)
  })

  it('the advance is not a route and not a pager: no navigation, no hash, no location', () => {
    const doorway = bodyOf(pageSource, DOORWAY_OPENER)
    for (const token of ['navigate', 'window.location', 'history', 'scrollIntoView', 'scrollBy', 'scrollLeft']) {
      expect(doorway, `the doorway never reaches for ${token}`).not.toContain(token)
    }
    expect(occurrences(pageSource, 'scrollBy'), 'the banned family members stay banned, page-wide').toBe(0)
  })
})
