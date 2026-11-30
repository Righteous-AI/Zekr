// THE ENDLESS TAIL (B46, operator addendum item B).
//
// One sentence for the law this module owns: the materialised queue grows forever. `FeedPage` holds
// the array and asks for rows; this file decides when a batch is due and what is in it; the player
// consumes the array as given and never appends, grows or reshuffles.
//
//   * the cursor coming within TAIL_TRIGGER tiles of the array end makes one append due;
//   * what is appended is BATCH_SIZE rows, ordered by the shipped balanced picker in
//     `src/lib/api.ts` -- the call below is the app's only one, and the file that owns the picker
//     stays byte-frozen under this card, so no second shuffler can be invented here;
//   * the pool a batch draws from is the rows this session has not put on screen yet;
//   * when nothing unseen remains, the shown set is CLEARED and the whole feed reshuffles behind
//     the cursor: the all-shown transition continues the tail rather than stopping it;
//   * the seam between the last materialised row and the first appended row never repeats a
//     channel. A colliding batch is re-drawn a bounded number of times under the same seeded
//     random, and if every draw still collides the batch rotates in place.
//
// Session memory only: nothing here touches a storage API. The shown set dies with the page, which
// is the assumption `README.md` records for the settings store and which this card inherits; the
// feed cache and the player's own storage live elsewhere and are untouched by this file.

import { buildQueue } from './api'
import type { ChannelRow, Reel } from '../types/reel'

/** How close to the end of the materialised array the cursor must come before another batch is due. */
export const TAIL_TRIGGER = 3

/** How many clips one appended batch carries. */
export const BATCH_SIZE = 40

/**
 * How many times a colliding batch may be re-drawn before the in-batch rotation settles the seam.
 * Bounded so a pathological feed cannot spin here: the rotation always terminates. The seam is
 * graded by the shipped test's outcome, not by this number, which is tuning (ruled at the B46
 * freeze in the shape `AUTOPLAY_GRACE_MS` was ruled at B43).
 */
const MAX_REDRAWS = 8

/**
 * The identity the seam compares: the channel id when the row carries one, its name otherwise.
 * Exported so the shipped test measures the same identity the planner compares, not its own guess.
 */
export function channelKey(reel: Reel): string {
  return reel.channelId ?? reel.channel
}

/**
 * The tail predicate, exported so the page can ask instead of comparing. The expression is pinned
 * byte-exact by the card: the named constant carries the threshold, never a bare digit.
 */
export function withinTail(length: number, activeIndex: number): boolean {
  return length - activeIndex <= TAIL_TRIGGER
}

/** True unless the batch opens on the channel the materialised array already ends on. */
function seamClear(batch: Reel[], seamChannel: string | null): boolean {
  if (batch.length === 0 || seamChannel === null) return true
  return channelKey(batch[0]) !== seamChannel
}

/**
 * Rotate the batch so it opens on a different channel than the seam. Content and count are
 * unchanged -- only where the batch starts. Returned unchanged when every row shares the seam
 * channel: a single-channel feed, where no ordering of the rows that exist can avoid the repeat.
 * That residual is named here and in the report, not smuggled past the test.
 */
function rotatePastSeam(batch: Reel[], seamChannel: string | null): Reel[] {
  if (seamClear(batch, seamChannel)) return batch
  const pivot = batch.findIndex((reel) => channelKey(reel) !== seamChannel)
  if (pivot < 0) return batch
  return batch.slice(pivot).concat(batch.slice(0, pivot))
}

export interface QueuePlannerOptions {
  /** The generator the picker draws from. Injectable so the tail is testable; the app ships the default. */
  random?: () => number
  /** Rows per batch. Defaults to BATCH_SIZE. Tests shrink it; the shipped value is the law. */
  batchSize?: number
}

export interface QueuePlanner {
  /** The initial window: the first `count` rows of the balanced order over the whole feed. */
  firstWindow(count: number): Reel[]
  /**
   * The rows to append now, or an empty array when nothing is due: the cursor is nowhere near the
   * end, this crossing has already been paid for, or there is nothing left to materialise.
   */
  extend(queue: Reel[], activeIndex: number): Reel[]
  /** The session-shown ids, observable so a test can watch the all-shown transition CLEAR them. */
  shownIds(): string[]
}

/**
 * The planner: the batch drawing, the seam fixing, and the memory of what this session has shown.
 * One instance per feed, owned by the page that renders the tail.
 */
export function createQueuePlanner(
  rows: Reel[],
  channels: ChannelRow[],
  options: QueuePlannerOptions = {},
): QueuePlanner {
  const random = options.random ?? Math.random
  const size = options.batchSize ?? BATCH_SIZE
  /** Session memory: every id materialised since the last all-shown transition. Nothing persisted. */
  const shown = new Set<string>()
  /** The array length each paid crossing grew FROM, so one crossing buys exactly one batch. */
  let paidAt = -1

  /** The app's only picker call site: the shipped balancer, ordered over the pool it is given. */
  const draw = (pool: Reel[]): Reel[] => buildQueue(pool, channels, random).slice(0, size)

  /** One batch, seam-checked: bounded re-draws under the seeded random, then a rotation. */
  const plan = (pool: Reel[], seamChannel: string | null): Reel[] => {
    let batch = draw(pool)
    for (let attempt = 0; attempt < MAX_REDRAWS && !seamClear(batch, seamChannel); attempt++) {
      batch = draw(pool)
    }
    return rotatePastSeam(batch, seamChannel)
  }

  /** Record what the tail has now put on screen, and hand the batch back untouched. */
  const mark = (batch: Reel[]): Reel[] => {
    for (const reel of batch) shown.add(reel.id)
    return batch
  }

  return {
    firstWindow(count: number): Reel[] {
      paidAt = -1
      const batch = draw(rows)
      return mark(count >= batch.length ? batch : batch.slice(0, count))
    },

    extend(queue: Reel[], activeIndex: number): Reel[] {
      // The page asks the predicate; the planner checks it again, so a caller that forgets still
      // cannot grow the tail early.
      if (!withinTail(queue.length, activeIndex)) return []
      if (queue.length === paidAt) return []
      const seamChannel = queue.length === 0 ? null : channelKey(queue[queue.length - 1])
      let pool = rows.filter((reel) => !shown.has(reel.id))
      if (pool.length === 0) {
        // The all-shown transition. The memory clears BEFORE the reshuffle batch is drawn, so the
        // marks afterwards are exactly that batch's -- a stale set would starve the tail forever,
        // and `shownIds()` is how the shipped test sees the clear rather than taking it on trust.
        shown.clear()
        pool = rows
      }
      const batch = plan(pool, seamChannel)
      // Recorded as the length the crossing grew from, so a caller that hands back the same
      // (stale) array twice -- a double-invoked render, a re-fired scroll -- is refused the second
      // batch, and the next crossing, at a longer array, is paid for again.
      paidAt = queue.length
      return mark(batch)
    },

    shownIds(): string[] {
      return [...shown]
    },
  }
}

/**
 * The channel filter. Given the feed's rows and the pinned channel id (or null for all), returns the
 * rows and channel table the planner should be built over. The planner draws the first window, every
 * endless batch and every refresh from exactly what it is handed, so filtering here once covers all
 * three. A pin that matches no row (a stale id after the feed changed) falls back to every channel
 * rather than leaving an empty screen.
 */
export function applyChannelPick(
  rows: Reel[],
  channels: ChannelRow[],
  pick: string | null,
): { rows: Reel[]; channels: ChannelRow[] } {
  if (pick === null) return { rows, channels }
  const kept = rows.filter((reel) => reel.channelId === pick)
  if (kept.length === 0) return { rows, channels }
  return { rows: kept, channels: channels.filter((channel) => channel.channelId === pick) }
}
