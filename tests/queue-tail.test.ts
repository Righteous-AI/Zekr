// THE ENDLESS TAIL, graded (B46, operator addendum item B).
//
// Four shipped legs over the planner in `src/lib/queueFeed.ts`: the batch seam, the avoidance of
// ids this session has already shown, the all-shown transition, and the growth rule itself. The
// card rules that the tail law is graded HERE and not by prose greps, so everything below walks a
// synthetic feed through the shipped planner and the shipped picker.
//
// Why the fixtures have TWO channels only (the freeze's ruling, and the arithmetic behind it): a
// batch of 5 over two channels must alternate a,b,a,b,a, so it ENDS on the channel it started
// with, and the batch after it opens on whichever channel the balancer's shuffled roster happens
// to put first. A seam collision is therefore near-certain, which is exactly the asymmetry these
// legs need: under the pinned seed the naive walk — the planner's own loop with the seam check
// removed — repeats a channel at seams 0, 2, 5 and 6 of eight, while the shipped planner repeats
// at none. The collision is measured on this fixture, not assumed: a fixture that never collides
// proves nothing. Named here because the paper should own the difference: the freeze's datum was
// that a THREE-channel synthetic passes with the check deleted, and at the proportions measured
// at this seat (10 rows a channel, batch 5, seeds 1-20) a three-channel synthetic collides too.
// The two-channel rule is obeyed as law; the proof these legs carry is this seat's own measurement.
//
// The batches here are 5 rows, not the shipped BATCH_SIZE, because a test has to be able to walk
// eight seams inside a scratch feed; the shipped value is pinned by the instrument's own
// whole-line leg, and the growth leg below runs at BATCH_SIZE to keep that value honest too.

import { describe, expect, it } from 'vitest'
import { buildQueue } from '../src/lib/api'
import {
  BATCH_SIZE,
  TAIL_TRIGGER,
  channelKey,
  createQueuePlanner,
  withinTail,
} from '../src/lib/queueFeed'
import type { ChannelRow, Reel } from '../src/types/reel'

/** The pinned generator seed. Measured: the naive walk collides at seams 0, 2, 5 and 6 here. */
const SEED = 2

/** A scratch batch size, so a test can walk seams inside a scratch feed. See the header. */
const BATCH = 5

/** The seams the seam leg walks. */
const SEAMS = 8

/** The same generator the picker legs elsewhere in this suite use — linear congruential, seedable. */
function seeded(start: number) {
  let s = start
  return () => {
    s = (s * 1103515245 + 12345) % 2147483648
    return s / 2147483648
  }
}

/**
 * A synthetic feed: `per` rows for each named channel. Ids are 11 characters and the rows carry
 * channel ids, so these are rows the real validator would accept, not toy objects.
 */
function synth(channels: string[], per: number): { rows: Reel[]; channels: ChannelRow[] } {
  const rows: Reel[] = []
  for (const ch of channels) {
    for (let i = 0; i < per; i++) {
      const id = `${ch}${String(i).padStart(10, '0')}`
      rows.push({
        id,
        platform: 'youtube',
        url: `https://www.youtube.com/watch?v=${id}`,
        title: `channel ${ch} clip ${i}`,
        channel: `channel ${ch}`,
        channelId: ch,
        tags: [],
        categories: [],
        publishedAt: null,
        durationSec: null,
      })
    }
  }
  return {
    rows,
    channels: channels.map((ch) => ({
      channelId: ch,
      channel: `channel ${ch}`,
      handle: `@${ch}`,
      count: per,
    })),
  }
}

/** The cursor that always sits exactly on the threshold, so an append is due on every step. */
const atThreshold = (length: number) => length - TAIL_TRIGGER

describe('endless tail: the queue planner', () => {
  it('seam never repeats a channel across a batch boundary', () => {
    const feed = synth(['a', 'b'], 15)
    const planner = createQueuePlanner(feed.rows, feed.channels, {
      random: seeded(SEED),
      batchSize: BATCH,
    })

    let queue = planner.firstWindow(BATCH)
    for (let batch = 0; batch < SEAMS; batch++) {
      const extra = planner.extend(queue, atThreshold(queue.length))
      expect(extra.length, `batch ${batch} appended a short batch -- the tail stopped growing`).toBe(BATCH)
      queue = queue.concat(extra)
    }
    expect(queue).toHaveLength(BATCH * (SEAMS + 1))

    // Eight boundaries: the last row of one batch against the first row of the next.
    for (let seam = 0; seam < SEAMS; seam++) {
      const boundary = BATCH * (seam + 1)
      const before = queue[boundary - 1] as Reel
      const after = queue[boundary] as Reel
      expect(
        channelKey(after) === channelKey(before),
        `seam ${seam} would repeat channel ${channelKey(after)} (${before.id} -> ${after.id})`,
      ).toBe(false)
    }
  })

  it('no batch reuses a shown id while unseen rows remain', () => {
    const feed = synth(['a', 'b'], 15)
    const planner = createQueuePlanner(feed.rows, feed.channels, {
      random: seeded(SEED),
      batchSize: BATCH,
    })

    let queue = planner.firstWindow(BATCH)
    let batchesWalked = 0
    for (let step = 0; step < feed.rows.length; step++) {
      const unseen = feed.rows.length - planner.shownIds().length
      if (unseen === 0) break
      const materialised = new Set(queue.map((row) => row.id))
      const extra = planner.extend(queue, atThreshold(queue.length))
      const reused = extra.filter((row) => materialised.has(row.id)).map((row) => row.id)
      expect(
        reused,
        `a batch repeated ${reused.join(', ')} while ${unseen} rows were still unseen`,
      ).toEqual([])
      batchesWalked += 1
      queue = queue.concat(extra)
    }

    expect(batchesWalked, 'this leg needs several pre-transition batches to walk').toBeGreaterThanOrEqual(4)
    expect(
      new Set(queue.map((row) => row.id)).size,
      'everything materialised before the transition is distinct',
    ).toBe(queue.length)
    expect(queue).toHaveLength(feed.rows.length)
  })

  it('the all-shown transition clears the shown set and continues by full reshuffle', () => {
    const feed = synth(['a', 'b'], 5)
    const planner = createQueuePlanner(feed.rows, feed.channels, {
      random: seeded(SEED),
      batchSize: BATCH,
    })

    let queue = planner.firstWindow(BATCH)
    expect(planner.shownIds()).toHaveLength(BATCH)

    const penultimate = planner.extend(queue, atThreshold(queue.length))
    expect(penultimate).toHaveLength(BATCH)
    queue = queue.concat(penultimate)
    expect(queue).toHaveLength(feed.rows.length)
    expect(
      planner.shownIds(),
      'the whole feed is marked shown before the transition fires',
    ).toHaveLength(feed.rows.length)

    const shownOnce = new Set(queue.map((row) => row.id))
    const reshuffle = planner.extend(queue, atThreshold(queue.length))

    // It CONTINUES: the tail does not end because the feed ran out.
    expect(reshuffle.length, 'the batch after the last unseen row keeps the tail going').toBe(BATCH)
    // And the memory was CLEARED, not carried: a stale set would leave 10 marks here where the
    // reshuffle batch re-marks 5.
    expect(
      planner.shownIds(),
      `the reshuffle leaves only its own marks (a stale set would still hold ${feed.rows.length})`,
    ).toHaveLength(BATCH)
    // The full-set path, not a leftover fragment: every row it carries is one this session saw.
    expect(
      reshuffle.every((row) => shownOnce.has(row.id)),
      'the reshuffle batch draws from the whole feed again',
    ).toBe(true)
  })

  it('within the tail threshold appends exactly one batch', () => {
    // The predicate's boundary values, at the shipped batch size: 37 in, 36 out.
    expect(withinTail(BATCH_SIZE, BATCH_SIZE - TAIL_TRIGGER), 'a cursor three tiles from the end is in the tail').toBe(true)
    expect(
      withinTail(BATCH_SIZE, BATCH_SIZE - TAIL_TRIGGER - 1),
      'one tile further out is not in the tail',
    ).toBe(false)

    const feed = synth(['a', 'b'], BATCH_SIZE)
    const planner = createQueuePlanner(feed.rows, feed.channels, { random: seeded(SEED) })
    const window = planner.firstWindow(BATCH_SIZE)
    expect(window, 'the initial window survives at PAGE size').toHaveLength(BATCH_SIZE)

    const grown = planner.extend(window, atThreshold(window.length))
    expect(grown, 'one crossing appends exactly one BATCH_SIZE batch').toHaveLength(BATCH_SIZE)
    expect(
      planner.extend(window, atThreshold(window.length)),
      'the same crossing cannot buy a second batch',
    ).toHaveLength(0)

    const queue = window.concat(grown)
    expect(planner.extend(queue, 0), 'a cursor far from the end appends nothing').toHaveLength(0)
    expect(
      planner.extend(queue, atThreshold(queue.length)),
      'the next crossing pays again',
    ).toHaveLength(BATCH_SIZE)
  })

  it('the first window is the initial window only, and the rows it did not take stay unseen', () => {
    const feed = synth(['a', 'b'], 15)
    const planner = createQueuePlanner(feed.rows, feed.channels, {
      random: seeded(SEED),
      batchSize: BATCH,
    })
    const window = planner.firstWindow(BATCH)

    expect(window).toHaveLength(BATCH)
    expect(planner.shownIds(), 'the window marks only what it put on screen').toHaveLength(BATCH)
    expect(
      feed.rows.length - planner.shownIds().length,
      'the rest of the feed is still unseen and still available',
    ).toBe(feed.rows.length - BATCH)
    expect(planner.extend(window, 0), 'no batch is due with the cursor at the start').toHaveLength(0)

    // The window is the shipped picker's order, not a second balancer invented beside it.
    expect(window.map((row) => row.id)).toEqual(
      buildQueue(feed.rows, feed.channels, seeded(SEED))
        .slice(0, BATCH)
        .map((row) => row.id),
    )
  })
})
