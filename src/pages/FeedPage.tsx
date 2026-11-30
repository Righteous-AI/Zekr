import { useEffect, useMemo, useRef, useState, type TouchEvent, type UIEvent } from 'react'
import { Link } from 'react-router-dom'
import { loadFeed, posterUrl, usesChannelFirst, type FeedResult } from '../lib/api'
import { createQueuePlanner, withinTail } from '../lib/queueFeed'
import { t, type MessageKey } from '../i18n/messages'
import ReelPlayer from '../components/ReelPlayer'
import type { Reel } from '../types/reel'

/**
 * Temporary render of whatever the ladder produced.
 *
 * The card design, the sanctioned embed player and the offline notice are B42 and B43. This page
 * exists so the startup ladder is observable: it shows where the clips came from, it shows the
 * bundled sample when there is no network and no cached copy, and -- B43 -- when the network leg
 * of the ladder failed it says so across the screen and offers the one repair a reader can act on.
 *
 * Strings ship in EN and AR together (AI_RULES.md), and this page keeps none of them: every label
 * is read from the one catalog, `src/i18n/messages.ts`, through `t()`. B28 wrote that catalog and
 * deleted the inline label table that used to sit in this file, so anything still English-or-Arabic
 * in here is a comment, not copy.
 */

function Label({ k }: { k: MessageKey }) {
  return (
    <>
      {t(k, 'en')} <span dir="rtl">/ {t(k, 'ar')}</span>
    </>
  )
}

/**
 * The INITIAL window only (B46): how much of the tail exists on first paint. `PAGE` no longer caps
 * the screen -- the materialised array grows past it as the reader swipes, which is the tail
 * planner's law in `src/lib/queueFeed.ts`, not a limit set here.
 */
const PAGE = 40

/**
 * The preload window, in tiles: exactly the tile AFTER the active one builds a player, and no tile
 * further than that does. Widening it is B46's law about the tail, not a knob to turn here.
 */
const LOOKAHEAD = 1

/**
 * The MOUNT window, in tiles (B50): how far from the cursor a tile may sit and still have a player
 * element at all. Named and pinned because the number is a decision with a crash behind it — the
 * E10 datum is V8 heap exhaustion then a renderer trap on the 2 GB test image when the endless tail
 * was flung deep, because every materialised tile held a live platform player and the mounted count
 * grew with the queue (deaths somewhere between eighty and one hundred and twenty tiles; the tail
 * law itself measured clean). Two tiles each side: `LOOKAHEAD` needs the next tile live and a swipe
 * back needs the previous one, which is one each spent, plus ONE tile of margin so a real fling does
 * not mount and tear an iframe at every single step. The cap this buys is `2 * MOUNT_WINDOW + 1`
 * live players whatever the queue holds, and it is the cap — a longer tail costs no more players.
 * Out-of-window tiles are not hidden by CSS: the page does not render their player at all, so the
 * iframe object is destroyed with the element. The tile ARRAY, its poster and the tail law are
 * untouched — this window bounds mounts, never rows.
 */
const MOUNT_WINDOW = 2

/**
 * The gesture threshold, in CSS pixels of downward travel on the scroller: how far a finger must
 * move from where it landed before this page calls the drag a pull-to-refresh. Named because that
 * number is a decision the product made, not a value to sprinkle through a handler.
 */
const SWIPE_DOWN_PX = 120

/**
 * The gesture's whole decision, exported so it can be graded without a mount -- the `isOffline`
 * shape this page already uses for the other signal it reads. A downward drag counts as a refresh
 * request on the FIRST tile and on no other tile; an upward drag never counts anywhere. Nothing in
 * this decision pages a tile, decrements an index, or navigates: a swipe down is not a page back.
 */
export function isRefreshSwipe(activeIndex: number, dyPx: number): boolean {
  return activeIndex === 0 && dyPx >= SWIPE_DOWN_PX
}

/**
 * The mount decision, exported so it can be graded at real positions without a mount (the
 * `isOffline` and `isRefreshSwipe` species — this lane ships no DOM environment, D-14/B31 owns that
 * door). A symmetric window around the cursor: the tile under the reader, the tile the preload looks
 * ahead to, the tile a swipe back returns to, and one tile of margin beyond each. It decides whether
 * a player ELEMENT exists, which is the only way this page knows how to end an iframe's life; it
 * never decides whether a ROW exists, and it never reads storage, a host or a URL.
 */
export function isPlayerMounted(activeIndex: number, index: number): boolean {
  return Math.abs(index - activeIndex) <= MOUNT_WINDOW
}

/**
 * The first word of the line the seam writes when the network leg of the ladder came back failed
 * (`src/lib/api.ts`, the trail built in `loadFeed`). B43's offline signal is that line and no
 * other: the seam never throws, so "offline" is not an exception to catch here but a report to
 * read. A try/catch around the call would be theater -- the ladder already swallows every failure
 * and hands back what it has.
 */
const OFFLINE_TRAIL_MARKER = 'network failed'

/**
 * The offline decision, spelled once and exported so the graded test can fire it at real trail
 * shapes without a mount (this lane installs no DOM environment; D-14/B31 owns that).
 *
 * `trail[0]` only, and a prefix match: the ladder writes the network rung first and appends the
 * rung it fell back to after it, so a later line saying the same words is history, not the state
 * the reader is in. Substring-anywhere would call a cached-copy screen offline forever.
 */
export function isOffline(trail: string[]): boolean {
  return trail[0] !== undefined && trail[0].startsWith(OFFLINE_TRAIL_MARKER)
}

/**
 * The poster half of one tile — the guard, lifted out of the map so it can be rendered in a test.
 *
 * It receives the value `posterUrl` already decided, and it is the reason that decision is worth
 * making before the JSX: `''` means the id is not a video id, so there is nothing to ask the poster
 * host for and the tile renders the dark box, `aria-hidden`, with no `img` element anywhere in it,
 * hidden or otherwise. A non-empty value is used verbatim as `src` — this component never assembles
 * a URL and never chooses a host.
 *
 * Shape only, on purpose: `tests/feed-page.test.tsx` renders it with `renderToStaticMarkup`, and
 * the server renderer runs no effects. Nothing here claims anything about `loadFeed`, effect
 * cancellation or cleanup; those stay device-and-bench questions.
 */
export function PosterSlot({ poster }: { poster: string }) {
  return poster === '' ? (
    <div className="max-h-[260px] w-full bg-zinc-900" aria-hidden="true" />
  ) : (
    <img src={poster} alt="" loading="lazy" className="max-h-[260px] w-full bg-zinc-900 object-cover" />
  )
}

/**
 * The offline notice's own words -- both halves of the catalog's pair, and nothing else.
 *
 * A full-surface notice has exactly one claim to make, and this is the only place in the app that
 * makes it: the pair lives in `src/i18n/messages.ts` and arrives through `t()`, so the line has one
 * copy in the built app (the graded test counts the Arabic half's bytes across `src/` to prove it).
 * Retyping it here would be a second truth for one state, and AR/EN pairs are the catalog's job.
 */
export function OfflineNotice() {
  return (
    <>
      <p className="text-base font-medium">{t('offline', 'en')}</p>
      <p className="text-base font-medium" dir="rtl">
        {t('offline', 'ar')}
      </p>
    </>
  )
}

/**
 * The header's first line: how many clips, and which ladder rung they came from.
 *
 * E5 (the badge fix). The line this component replaces assembled the badge with a string template,
 * and interpolating a React element into a template literal calls its `toString()`: the header on a
 * real screen printed the count, the separator, and the literal text `[object Object]` in place of
 * the label (`cl-zekr`'s E4 device FAIL, `auditor/VERDICT.md`). The count survived; the badge is the
 * app's only in-app statement of the rung the reader is on, and it had none.
 *
 * So the count, the ` · ` separator (U+00B7, the same codepoint the old line used) and the label are
 * JSX **children** here, which is the only position a component can render from. `src/` is swept for
 * the old shape by a leg in `auditor/PLAN.md` "### Step E5", and that sweep reads comments too, so
 * this comment does not reproduce the defective form.
 *
 * Props in, nothing else read: no state, no `window`, no effect. `tests/feed-badge.test.tsx` renders
 * it with `renderToStaticMarkup`, the same server renderer `tests/feed-page.test.tsx` uses; effects
 * and live text stay D-14/B31's ground.
 */
export function SourceLine({
  count,
  sourceKey,
}: {
  count: number
  sourceKey: MessageKey | null
}) {
  return (
    <>
      {count} · {sourceKey === null ? null : <Label k={sourceKey} />}
    </>
  )
}

export default function FeedPage() {
  const [result, setResult] = useState<FeedResult | null>(null)
  /** Which tile the reader is on. One number, owned by the page: the player never decides it. */
  const [activeIndex, setActiveIndex] = useState(0)
  /**
   * Bumping this re-runs the ladder below. It exists so the retry control re-uses the one call
   * site above instead of growing a second fetch path next to it -- two call sites is two
   * cancellation bugs, and the card's law is that retry re-runs the shipped path and nothing else.
   */
  const [reloadToken, setReloadToken] = useState(0)
  /** Bumping this rebuilds the planner: the lever of the one refresh path, and nothing else's. */
  const [sessionToken, setSessionToken] = useState(0)
  /** True between a refresh being asked for and reel 0 being painted again. */
  const [refreshing, setRefreshing] = useState(false)

  useEffect(() => {
    let cancelled = false
    // `?sample=1` (dev switch, AI_RULES.md) forces the bundled copy.
    const forceSample = /([?&])sample\b/.test(window.location.hash) || /([?&])sample\b/.test(window.location.search)
    void loadFeed({ forceSample }).then((r) => {
      if (!cancelled) setResult(r)
    })
    return () => {
      cancelled = true
    }
  }, [reloadToken])

  /**
   * The tail planner, rebuilt whenever the ladder hands back a different feed (a retry included)
   * AND whenever the session token moves, which is what a refresh does. It owns the growing-tail
   * law and the session memory of what has been on screen; this page only asks it for rows and
   * never orders them itself. The restart is THIS rebuild: a fresh planner is a fresh empty shown
   * memory, so the reset needs no edit to the tail module and no second builder.
   */
  const planner = useMemo(() => {
    if (result?.feed == null) return null
    return createQueuePlanner(result.feed.reels, result.feed.channels)
  }, [result, sessionToken])

  /**
   * The materialised tail: the initial window plus every batch the tail law has appended since.
   * The array lives here, in the page that renders it; the planner only decides what to append.
   */
  const [queue, setQueue] = useState<Reel[]>([])

  // A different feed -- or a refresh, which hands back a new planner -- restarts the materialised
  // array from its initial window, and the shown memory that died with the old planner is not
  // carried into it. This is the only place the array is ever set, so it is also the only place the
  // loading mark is allowed to go away again: reel 0 has content the moment this runs.
  useEffect(() => {
    setQueue(planner === null ? [] : planner.firstWindow(PAGE))
    setRefreshing(false)
  }, [planner])

  /**
   * B46's tail law, fired from the two places the cursor moves. The page ASKS the predicate and
   * appends whatever the planner hands back -- one batch per crossing, because the planner refuses
   * a second append for a crossing it has already paid for. Nothing on this page balances, sorts
   * or shuffles a row: the picker lives in `src/lib/api.ts` and this page holds no call to it.
   */
  const growIfNeeded = (index: number) => {
    if (planner === null || !withinTail(queue.length, index)) return
    const extra = planner.extend(queue, index)
    if (extra.length === 0) return
    setQueue(queue.concat(extra))
  }

  /**
   * Which tile is on screen, read from the scroller rather than guessed. The tiles are uniform and
   * snap-paged, so one tile is one step and the scroll offset says which step is in view: swipe up
   * advances, swipe down returns, and this only listens. A tile the reader is leaving hands its
   * player back inside the player itself (its own screen-ownership report), so the page's job here
   * is only to say which tile may sound.
   */
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const scroller = event.currentTarget
    const step = scroller.firstElementChild?.clientHeight ?? 0
    if (step <= 0) return
    const index = Math.min(Math.max(Math.round(scroller.scrollTop / step), 0), Math.max(queue.length - 1, 0))
    if (index === activeIndex) return
    setActiveIndex(index)
    growIfNeeded(index)
  }

  /**
   * The retry control's whole job: run the ladder again. Nothing is cleared first -- the cache and
   * the sample are still the fallbacks, and a retry that throws them away would leave the reader
   * with a blank screen the moment the network is still down.
   */
  const retryFeed = () => {
    setReloadToken((token) => token + 1)
  }

  /**
   * The one refresh path (B47). A refresh is a session restart, not a second feed: the planner is
   * rebuilt (and a rebuilt planner is a planner whose shown memory is empty -- the reset lives in
   * the rebuild), the materialised array rematerialises from its initial window in the effect that
   * owns it, and the cursor jumps back to reel 0. It is fired by exactly two triggers: the control
   * rendered under the offline overlay below, and the first-tile gesture this file's touch pair
   * recognises. Nothing is fetched here -- the card's law is that a refresh is a local re-plan over
   * the rows the ladder already loaded, and the offline path stays B43's.
   */
  const refreshFeed = () => {
    if (planner === null) return
    setRefreshing(true)
    setSessionToken((token) => token + 1)
    setActiveIndex(0)
  }

  /**
   * The second trigger, and why it is a touch pair rather than a scroll report: at the top of the
   * first tile there is nothing above it to scroll into, so the scroller never answers for a drag
   * that starts there. The page measures the drag and asks the exported decision about it. A drag
   * that is not a refresh is left exactly where it was: no tile is paged, nothing is decremented,
   * and no route is taken.
   */
  const touchStartY = useRef<number | null>(null)

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartY.current = event.touches[0]?.clientY ?? null
  }

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startY = touchStartY.current
    touchStartY.current = null
    if (startY === null) return
    const dy = (event.changedTouches[0]?.clientY ?? startY) - startY
    if (isRefreshSwipe(activeIndex, dy)) refreshFeed()
  }

  /**
   * A tile asked to be left behind (its clip cannot play, and the player already waited). The
   * reader moves one tile on, and only if they are still standing on the tile that asked: a tile
   * that errored off-screen, or one whose reader has already swiped away, moves nobody.
   */
  const advancePast = (index: number) => {
    const next = Math.min(index + 1, Math.max(queue.length - 1, 0))
    setActiveIndex((current) => (current === index ? next : current))
    // Asking the tail for a batch is a request, not a claim: if the reader has already swiped off
    // this tile the cursor never lands where this asks, and the planner sees either a cursor that
    // is nowhere near the end or a crossing it has already paid for, and appends nothing.
    if (next !== index) growIfNeeded(next)
  }

  const feed = result?.feed ?? null
  const sourceKey: MessageKey | null =
    feed === null ? null : feed.origin === 'network' ? 'live' : feed.origin === 'cache' ? 'cache' : 'sample'
  const offline = result !== null && isOffline(result.trail)

  return (
    <section className="relative flex h-dvh w-full flex-col bg-black text-white">
      <header className="shrink-0 px-3 py-2 text-xs leading-relaxed opacity-80">
        <div>
          {result === null ? <Label k="loading" /> : <SourceLine count={feed?.count ?? 0} sourceKey={sourceKey} />}
        </div>
        {feed !== null && (
          <div className="opacity-70">
            <Label k={usesChannelFirst(feed) ? 'balanced' : 'unbalanced'} />
          </div>
        )}
        {result !== null && (
          <ul className="mt-1 list-inside list-disc opacity-60">
            {result.trail.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ul>
        )}
      </header>
      {result !== null && feed === null && (
        <div className="px-3 py-6 text-sm">
          <p>{t('empty', 'en')}</p>
          <p dir="rtl" className="mt-1">
            {t('empty', 'ar')}
          </p>
        </div>
      )}
      <div
        className="min-h-0 flex-1 overflow-y-auto snap-y snap-mandatory"
        onScroll={onScroll}
        onTouchEnd={onTouchEnd}
        onTouchStart={onTouchStart}
      >
        {queue.map((reel, index) => {
          // Empty means the id is not a video id, so no poster request is built for it at all.
          const poster = posterUrl(reel.id)
          // The key carries the position because an endless tail repeats ids: once the feed has
          // all been shown, the reshuffle puts a clip on screen a second time, and a duplicate key
          // would let one tile answer for another. Position is stable for an array that only ever
          // grows at its end.
          return (
            <article key={`${index}-${reel.id}`} className="min-h-[70vh] snap-start border-b border-zinc-800 p-3">
              {/* The poster stays the tile's still surface: the guard owns the page's one `img`, and
                  it is what a reader sees before a player exists at all. The player mounts BESIDE it,
                  built for the tiles inside the mount window of the cursor and for no others -- the
                  platform's own player, from the hosts table, for a clip this queue chose. Every tile
                  keeps its poster however far it sits; only the players are windowed. */}
              <PosterSlot poster={poster} />
              {isPlayerMounted(activeIndex, index) && (
                <ReelPlayer
                  active={index === activeIndex}
                  onSkip={() => advancePast(index)}
                  preloadNext={index === activeIndex + LOOKAHEAD}
                  reelId={reel.id}
                />
              )}
              <h2 className="mt-2 text-base font-medium">{reel.title}</h2>
              <p className="mt-1 text-xs opacity-70">{reel.channel}</p>
            </article>
          )
        })}
      </div>
      {offline && (
        /* B43: the network leg failed, so whatever is behind this is a cached copy or the bundled
           sample. Full-surface because a reader who thinks the app is live will not look for a
           small note; translucent because the clips behind it are still worth reading. The notice's
           words come from the catalog; the control below is the page's own handler. */
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-black/85 px-6 text-center" role="status">
          <OfflineNotice />
          <button
            className="rounded-full border border-zinc-400 px-4 py-2 text-sm"
            onClick={retryFeed}
            type="button"
          >
            {t('retry', 'en')} <span dir="rtl">/ {t('retry', 'ar')}</span>
          </button>
        </div>
      )}
      {/* B47: the refresh control, and the in-flight mark beside it. Both sit AFTER the offline
          overlay in this file on purpose -- the protected `tests/reel-states.test.tsx` reads the
          page's FIRST button literal as the retry control, so a second control that queues ahead of
          it would silently change what that leg reads. Positioned top-right for the thumb, which is
          presentation; the file order is the part with a leg on it. */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-end gap-2 px-3 py-2">
        {/* B51 (E10 RED-2): the settings screen has existed since B41 and nothing on the feed
            could reach it by touch -- E10 counted zero anchors on this screen. The affordance is a
            router Link, not a state flag: it renders a real anchor whose target is the path the
            route table already mounts, so it is keyboard- and screen-reader-accessible by
            construction and the table stays the only place a path is decided. Its words are the
            catalog's own settings pair, carried by the page's Label, which is why this file gains a
            key NAME and not one byte of copy. It joins the EXISTING floating row, BEFORE the
            refresh control: a justify-end row mirrors the pair under RTL with no physical left/right
            bytes, the page's first button literal stays the offline retry that the protected
            reel-states leg reads, and the row declines pointer events to its children individually,
            so this anchor takes its own. */}
        <Link
          className="pointer-events-auto rounded-full border border-zinc-400 bg-black/60 px-3 py-1 text-xs"
          to="/settings"
        >
          <Label k="settings" />
        </Link>
        <button
          className="pointer-events-auto rounded-full border border-zinc-400 bg-black/60 px-3 py-1 text-xs disabled:opacity-40"
          disabled={planner === null || refreshing}
          onClick={refreshFeed}
          type="button"
        >
          <Label k="refresh" />
        </button>
      </div>
      {refreshing && (
        <div
          aria-hidden="true"
          className="refresh-loading pointer-events-none absolute inset-x-0 top-14 z-30 flex justify-center"
          data-testid="refresh-loading"
        >
          <span className="block h-6 w-6 animate-spin rounded-full border-2 border-white/25 border-t-white" />
        </div>
      )}
    </section>
  )
}
