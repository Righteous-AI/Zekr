/**
 * B50 — the MOUNT window, graded in the node environment.
 *
 * The reason on record is a crash, not a style rule: E10 flung the endless tail on the 2 GB test
 * image and the app died of V8 heap exhaustion and then a renderer trap, in 2 sessions out of 2,
 * somewhere between eighty and one hundred and twenty tiles -- because every materialised tile held
 * a live platform player and the mounted count therefore grew with the queue. This file grades the
 * bound: a named window of two tiles each side of the cursor, so the mounted SET has a size that
 * does not depend on how long the tail has become. What is graded here is the exported decision at
 * real positions (the `isOffline` / `isRefreshSwipe` species); what is NOT graded here, named so
 * nobody reads it as graded: the live iframe count and the memory itself, which belong to the E11
 * device legs (no static instrument bounds a V8 heap), and any real mount/unmount, since this lane
 * installs no DOM environment (D-14/B31 owns that door, and installing one is outside this card).
 */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isPlayerMounted } from '../src/pages/FeedPage'

/**
 * The page's own bytes, read to grade the PAIRING the instrument also pins: the exported decision
 * and the single `<ReelPlayer>` element it is supposed to gate. A leg that reads only the decision
 * cannot see a gate that has been neutered (`... || true && (`) or inverted (`!isPlayerMounted(...)`)
 * -- probes M13/M14 in the report showed such a page passes every byte-leg AND a decision-only
 * suite. This leg is the seat's own answer to that hole; the E11 device legs stay the real judge.
 */
const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')
const pageLines = pageSource.split('\n')

/**
 * The window this card's instrument pins whole-line in the page (`const MOUNT_WINDOW = 2`).
 * Repeated here ON PURPOSE: the decision under test is the page's, and a mirror is what makes a
 * widened window fail THIS file rather than quietly moving both sides together. The cap it buys is
 * 2 * WINDOW + 1 mounted players, mid-array.
 */
const WINDOW = 2
const CAP = 2 * WINDOW + 1

/** The lengths E10 flung: the tail's first paint, the depth it died at, and four times that. */
const LENGTHS = [40, 80, 120, 240]

/** The mounted set a cursor produces in an array of `length` tiles. */
function mountedSet(length: number, cursor: number): number[] {
  const out: number[] = []
  for (let index = 0; index < length; index++) {
    if (isPlayerMounted(cursor, index)) out.push(index)
  }
  return out
}

describe('the mount window: a bound on live players, not on rows', () => {
  it('a tile inside the window is mounted and a tile outside it is not', () => {
    // The boundary is graded on BOTH edges from both sides of the cursor, at a cursor that is far
    // enough from the ends of the array for the window to be whole.
    const cursor = 20
    const mounted = mountedSet(60, cursor)
    expect(mounted, 'the window is CAP tiles wide mid-array').toEqual(
      Array.from({ length: CAP }, (_, offset) => cursor - WINDOW + offset),
    )
    expect(mounted.length, 'and that is the whole mounted set').toBe(CAP)

    for (let offset = -WINDOW; offset <= WINDOW; offset++) {
      expect(isPlayerMounted(cursor, cursor + offset), `offset ${offset} is inside`).toBe(true)
    }
    expect(isPlayerMounted(cursor, cursor - WINDOW - 1), 'one tile behind the window is out').toBe(false)
    expect(isPlayerMounted(cursor, cursor + WINDOW + 1), 'one tile ahead of it is out').toBe(false)
    expect(
      isPlayerMounted(cursor, cursor - WINDOW - 40),
      'a far tile in a long tail is out, however long the tail is',
    ).toBe(false)

    // The window is about the cursor and the tile only: nothing else about the pair can matter.
    expect(
      isPlayerMounted(0, 2),
      'two tiles from the head of the array',
    ).toBe(isPlayerMounted(7, 9))
    expect(isPlayerMounted(0, 3)).toBe(isPlayerMounted(7, 10))
  })

  it('the mounted count never grows with the queue: five tiles at length four hundred', () => {
    for (const length of LENGTHS) {
      const cursor = Math.floor(length / 2)
      const mounted = mountedSet(length, cursor)
      expect(mounted.length, `a mid-array cursor in ${length} tiles mounts CAP players`).toBe(CAP)
    }

    // And the bound holds at EVERY cursor in the longest array, not just mid-array: the head and the
    // tail of the array are where a naive window clamps, and they are smaller, never larger.
    const longest = LENGTHS[LENGTHS.length - 1]
    let worst = 0
    let worstCursor = -1
    for (let cursor = 0; cursor < longest; cursor++) {
      const size = mountedSet(longest, cursor).length
      if (size > worst) {
        worst = size
        worstCursor = cursor
      }
    }
    expect(worst, `the mounted count never exceeds CAP at any cursor in ${longest} tiles`).toBe(CAP)
    // Where the bound IS reached, named rather than waved at: the window is only clamped while it
    // hangs off the end of the array, so it is whole from the cursor WINDOW tiles in, and it stops
    // being whole WINDOW tiles from the end. Everywhere between, it is CAP -- that flat stretch is
    // the whole point: it does not matter whether the array is 40 tiles long or 240.
    expect(worstCursor, 'the bound is first reached as deep into the array as it can be').toBe(WINDOW)
    expect(
      mountedSet(longest, longest - 1 - WINDOW).length,
      'and it is still the bound that far from the head',
    ).toBe(CAP)
    expect(mountedSet(longest, 0).length, 'at the head only the head and its followers are live').toBe(WINDOW + 1)
    expect(mountedSet(longest, longest - 1).length, 'and the same at the tail').toBe(WINDOW + 1)

    // The statement this card exists for, spelled as a ratio: at the depth E10 died, the un-windowed
    // page mounted one player per tile; the windowed page mounts CAP.
    const depth = 120
    expect(mountedSet(depth, 60).length, 'the fix is a constant where the queue is a length').toBe(CAP)
    expect(depth, 'the queue at that depth is far larger than the mounted set').toBeGreaterThan(20 * CAP)
  })

  it('sliding the cursor one tile hands the window over at exactly one tile', () => {
    for (const cursor of [4, 9, 33, 100]) {
      const before = mountedSet(240, cursor)
      const after = mountedSet(240, cursor + 1)
      const gained = after.filter((index) => !before.includes(index))
      const lost = before.filter((index) => !after.includes(index))
      expect(gained, 'one tile enters at the far edge').toEqual([cursor + 1 + WINDOW])
      expect(lost, 'exactly one tile leaves at the near edge').toEqual([cursor - WINDOW])
      expect(after.length, 'the set never grows during a slide').toBe(CAP)
    }

    // Both directions, and the handover is symmetric: walking the cursor the other way is the same
    // one-tile trade in the other direction.
    for (const cursor of [12, 55]) {
      const before = mountedSet(240, cursor)
      const after = mountedSet(240, cursor - 1)
      expect(
        after.filter((index) => !before.includes(index)),
        'backing the cursor up brings the tile behind it into the window',
      ).toEqual([cursor - 1 - WINDOW])
      expect(
        before.filter((index) => !after.includes(index)),
        'and drops the tile the window has moved past',
      ).toEqual([cursor + WINDOW])
    }

    // A whole walk: no cursor anywhere in the walk widens the set, and every tile that enters was
    // out one step before (no two windows alive at once).
    let walked: number[] = []
    for (let cursor = 0; cursor < 200; cursor++) {
      const set = mountedSet(240, cursor)
      expect(set.length, `cursor ${cursor} stays inside the bound`).toBeLessThanOrEqual(CAP)
      walked = set
    }
    expect(walked, 'the last step of the walk is still a whole window').toEqual(
      Array.from({ length: CAP }, (_, offset) => 199 - WINDOW + offset),
    )
  })

  it('the cursor tile and its preload-next tile are always mounted', () => {
    // The two contracts the window must never cut: the tile under the reader (B42's one-sounding)
    // and the single tile the page preloads the next clip for (B42/B46's LOOKAHEAD = 1).
    for (const length of LENGTHS) {
      for (let cursor = 0; cursor < length; cursor++) {
        expect(isPlayerMounted(cursor, cursor), `the cursor tile in ${length} tiles is live`).toBe(true)
        if (cursor + 1 < length) {
          expect(
            isPlayerMounted(cursor, cursor + 1),
            `the preload-next tile in ${length} tiles is live`,
          ).toBe(true)
        }
        if (cursor > 0) {
          expect(
            isPlayerMounted(cursor, cursor - 1),
            `the tile a swipe back returns to in ${length} tiles is live`,
          ).toBe(true)
        }
      }
    }

    // A player is torn down only where a swipe cannot land on it: outside the window the cursor is
    // more than WINDOW tiles away, which is the same predicate the page gates the element with.
    for (const cursor of [0, 7, 41, 199]) {
      expect(isPlayerMounted(cursor, cursor + WINDOW + 1), 'beyond the window, no player').toBe(false)
      expect(isPlayerMounted(cursor, cursor - WINDOW - 1), 'and none behind it either').toBe(false)
    }
  })

  it('the page gates its one player element on the decision and on nothing else', () => {
    // The gate line, byte-exact. An exact value is the point: `=== true`, `|| true` and a leading
    // `!` all keep the instrument's substring legs green (probes M11/M13/M14) while they change
    // which tiles get a player -- widening the bound back toward the crash, or muting the tile the
    // reader is standing on.
    const gateLines = pageLines.filter((line) => line.trim().startsWith('{isPlayerMounted'))
    expect(gateLines, 'the page opens exactly one JSX conditional on the decision').toHaveLength(1)
    expect(gateLines[0].trim(), 'the gate is the decision alone, unadorned').toBe(
      '{isPlayerMounted(activeIndex, index) && (',
    )

    // One player element in the file, alive only inside that conditional: after the gate, before the
    // first closing of it.
    expect(
      pageLines.filter((line) => line.includes('<ReelPlayer')),
      'the page renders exactly one player element, for every tile that gets one',
    ).toHaveLength(1)
    const gateAt = pageLines.indexOf(gateLines[0])
    const playerAt = pageLines.findIndex((line) => line.includes('<ReelPlayer'))
    const closedAt = gateAt + pageLines.slice(gateAt + 1).findIndex((line) => line.trim() === ')}')
    expect(gateAt, 'the gate was found').toBeGreaterThan(-1)
    expect(playerAt, 'the element sits inside the conditional the gate opens').toBeGreaterThan(gateAt)
    expect(playerAt, 'and before that conditional closes').toBeLessThan(closedAt)

    // The pairing carries the two B42 contracts across into the windowed element untouched.
    const element = pageLines.slice(playerAt, closedAt).join('\n')
    expect(element, 'the one-sounding line rides the gate').toContain('active={index === activeIndex}')
    expect(element, 'the preload-next line rides the gate').toContain(
      'preloadNext={index === activeIndex + LOOKAHEAD}',
    )
    expect(element, 'and the skip lever rides it too').toContain('onSkip={() => advancePast(index)}')

    // The decision is named exactly twice in the page: its signature and this one gate. A second
    // call site means a second opinion about what is mounted.
    expect(pageSource.match(/isPlayerMounted/g) ?? [], 'signature + one gate, no more').toHaveLength(2)

    // The poster is NOT windowed: every tile keeps its still surface, so a far tile is a poster and
    // a headline, never an empty box.
    expect(
      pageLines.filter((line) => line.includes('<PosterSlot')).length,
      'the poster is rendered once per tile, ungated',
    ).toBe(1)
    const posterAt = pageLines.findIndex((line) => line.includes('<PosterSlot'))
    expect(posterAt, 'and it sits outside the window conditional, before it').toBeLessThan(gateAt)
  })
})
