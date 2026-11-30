// REFRESH, graded (B47, operator addendum item A).
//
// One refresh path. B47 gave it two triggers; B55 (ORDERS-2026-11-30 §2) DELETED the on-screen
// control and RULED THE GESTURE TO STAY, so the pull-down on the FIRST tile is the trigger this
// file grades, byte-exact, and the control census below is re-ruled to the offline retry alone.
//
// The species is the one this lane already uses for page decisions (`isOffline` at B43, the badge
// at E5, the poster guard at B33): the DECISION is an exported pure function and is fired at real
// arguments, and the things that cannot be decided without a mount -- whether a touch event
// arrives, whether the scroller repaints -- are graded as source shape on the page's own bytes and
// named as such. This suite installs no DOM environment (D-14/B31 owns that ground), so nothing
// here pretends to have tapped a screen: the gesture arithmetic, the handler's wiring, the reset by
// REBUILD and the mark's copylessness are what is actually proved.

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createQueuePlanner } from '../src/lib/queueFeed'
import { isRefreshSwipe } from '../src/pages/FeedPage'
import type { ChannelRow, Reel } from '../src/types/reel'

const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')

/**
 * The value `SWIPE_DOWN_PX` is pinned to by the card's own whole-line leg, named here so the
 * boundary probes below say what they mean instead of sprinkling a magic number.
 */
const THRESHOLD = 120

/** A small two-channel feed -- the shape the tail module balances over. */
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

const WINDOW = 5

describe('refresh: one path, two triggers, no way back', () => {
  it('a swipe down on the first tile refreshes the feed', () => {
    // The threshold is a threshold: exactly on it counts, one pixel short does not.
    expect(isRefreshSwipe(0, THRESHOLD), 'a drag of exactly the named distance is a refresh').toBe(true)
    expect(isRefreshSwipe(0, THRESHOLD * 4), 'a longer drag is the same request').toBe(true)
    expect(isRefreshSwipe(0, THRESHOLD - 1), 'one pixel short is a drag, not a refresh').toBe(false)
    expect(isRefreshSwipe(0, 0), 'a tap is not a drag').toBe(false)
    expect(isRefreshSwipe(0, -THRESHOLD), 'a drag UPWARD is never a refresh').toBe(false)

    // And the decision is the gesture's only gate to the one handler: the branch is wired once,
    // in the touch pair, and it leads to the handler and nowhere else.
    expect(
      pageSource.match(/if \(isRefreshSwipe\(touchStartIndex\.current, dy\)\) refreshFeed\(\)/g) ?? [],
      'the gesture branch reaches the handler, once',
    ).toHaveLength(1)
    expect(
      pageSource.match(/onTouchStart=\{onTouchStart\}/g) ?? [],
      'the scroller carries the touch pair',
    ).toHaveLength(1)
    expect(
      pageSource.match(/onTouchEnd=\{onTouchEnd\}/g) ?? [],
      'the scroller carries the touch pair',
    ).toHaveLength(1)
  })

  it('the same swipe on any later tile never refreshes and never navigates back', () => {
    for (const index of [1, 2, 7, 39, 999]) {
      expect(isRefreshSwipe(index, THRESHOLD), `tile ${index} may not ask for a refresh`).toBe(false)
      expect(
        isRefreshSwipe(index, THRESHOLD * 30),
        `tile ${index} at any distance is the scroller's business alone`,
      ).toBe(false)
    }

    // "Never navigates back", graded as arithmetic: the page contains no decrement of the cursor
    // anywhere, so there is no previous-tile path for the gesture to be routed into.
    //
    // B56 PIN RETIREMENT (ruled by the card, one of three files). Two legs here froze B55's world,
    // in which the page owned no routing byte of any kind. ORDERS-2026-11-30 §3 puts ONE route in
    // the page -- a swipe left opens settings -- so the blanket "no navigate( anywhere" leg cannot
    // stand against the order, and it is re-ruled into the STEP law below: no stepped navigation,
    // forwards or back, which is the thing this leg existed to prove (a refresh is a session
    // restart, never a step). The browser-history ban survives, minus the router-hook token the
    // order now requires in the page. The card grades both directions of this re-rule: reinstating
    // the retired blanket leg reddens its pin, and leaving the step law out reddens another.
    expect(pageSource, 'no previous-tile arithmetic in the page').not.toContain('activeIndex - 1')
    expect(pageSource, 'no index decrement either').not.toContain('index - 1')
    expect(
      pageSource,
      'no stepped navigation: a refresh is a session restart, never a step back or forward',
    ).not.toMatch(/navigate\(-\d|navigate\([0-9]/)
    expect(pageSource, 'the page touches no browser-history API').not.toMatch(/window\.history|history\.|useLocation/)

    // One handler, and since B55 exactly ONE caller: it is defined once and named on two lines --
    // its declaration and the gesture. (The third line this leg counted was the floating refresh
    // control §2 deleted: a pin-retirement, ruled in the card, not a pass earned quietly.)
    expect(
      pageSource.match(/const refreshFeed = \(\) => \{/g) ?? [],
      'one refresh handler, not two',
    ).toHaveLength(1)
    expect(
      pageSource.split('\n').filter((line) => line.includes('refreshFeed')),
      'declaration + gesture, and no caller left over from the deleted control',
    ).toHaveLength(2)
  })

  it('a refresh hands a fresh planner whose shown memory starts empty', () => {
    const feed = synth(['a', 'b'], 6)
    const before = createQueuePlanner(feed.rows, feed.channels, { batchSize: WINDOW })
    let queue = before.firstWindow(WINDOW)
    expect(before.shownIds(), 'a window marks what it put on screen').toHaveLength(WINDOW)
    const extra = before.extend(queue, queue.length - 3)
    expect(extra.length, 'the tail grew').toBeGreaterThan(0)
    queue = queue.concat(extra)
    expect(before.shownIds().length, 'the session memory now carries the tail').toBe(queue.length)

    // The restart the page performs: it does not reach into the planner and empty anything -- it
    // builds ANOTHER one, which is what a fresh session means. This is the same call the page's
    // memo makes when the session token moves.
    const restarted = createQueuePlanner(feed.rows, feed.channels, { batchSize: WINDOW })
    expect(restarted.shownIds(), 'the rebuilt planner remembers nothing of the old session').toEqual([])
    const freshWindow = restarted.firstWindow(WINDOW)
    expect(freshWindow).toHaveLength(WINDOW)
    expect(restarted.shownIds(), 'and only the new window is marked').toHaveLength(WINDOW)
    expect(
      new Set(freshWindow.map((row) => row.id)).size,
      'the fresh window is distinct rows, not a repeat',
    ).toBe(WINDOW)

    // The page's side of the same law: the restart rides the dependency pair, and the module is
    // called from ONE site -- no second builder smuggled in to do the resetting.
    expect(pageSource, 'the planner depends on the session token').toContain('}, [result, sessionToken])')
    expect(pageSource, 'the handler is the only thing that moves it').toContain(
      'setSessionToken((token) => token + 1)',
    )
    expect(
      pageSource.match(/createQueuePlanner\(/g) ?? [],
      'exactly one builder call site in the page',
    ).toHaveLength(1)
    // The jump to reel 0 belongs to the same handler that emits the restart.
    expect(pageSource).toContain('setActiveIndex(0)')
    expect(pageSource).toContain('setRefreshing(true)')
    expect(pageSource, 'the guard comes first: no planner, no session restart').toContain(
      'if (planner === null) return',
    )
  })

  it('the loading mark starts hidden and carries no copy of its own', () => {
    // B55 RE-RULES this leg's control census rather than deleting it: ORDERS-2026-11-30 §2 took the
    // floating refresh control off the screen, so the offline retry is now the page's ONLY button.
    // The control-slice pair this leg used to run on the deleted control retired with it (report
    // B55, retirement (f)); the in-flight MARK checks below survive byte-exact, as the card rules.
    expect(
      pageSource.match(/<button/g) ?? [],
      'one button left on the screen, and it is the offline repair',
    ).toHaveLength(1)
    expect(
      pageSource.match(/onClick=\{retryFeed\}/g) ?? [],
      'wired to the retry handler, once, and nowhere else',
    ).toHaveLength(1)

    // The mark is conditional on the state: it is not in the tree at all until a refresh is in
    // flight, and it is taken away by the same effect that paints the new window.
    const from = pageSource.indexOf('{refreshing && (')
    expect(from, 'the mark is rendered under the in-flight flag alone').toBeGreaterThan(-1)
    const mark = pageSource.slice(from, pageSource.indexOf(')}', from))
    expect(mark).toContain('refresh-loading')
    expect(mark, 'the mark is a visual cue, not an announcement').toContain('aria-hidden="true"')
    expect(mark, 'the mark keeps no copy of its own: no catalog lookup inside it').not.toMatch(/\bt\(/)
    expect(mark, 'no label component inside the mark').not.toContain('<Label')
    expect(mark, 'no catalog object inside the mark').not.toContain('MESSAGES')
    expect(
      pageSource.match(/refresh-loading/g) ?? [],
      'one token, named exactly twice -- a third occurrence means a second mark',
    ).toHaveLength(2)
    expect(pageSource).toContain('const [refreshing, setRefreshing] = useState(false)')
    expect(pageSource).toContain('setRefreshing(false)')

  })
})
