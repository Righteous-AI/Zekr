import { useEffect, useMemo, useRef, useState, type TouchEvent, type UIEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadFeed, usesChannelFirst, type FeedResult } from '../lib/api'
import { applyChannelPick, createQueuePlanner, withinTail } from '../lib/queueFeed'
import { getSettings } from '../lib/cap/settingsStore'
import { t, type MessageKey } from '../i18n/messages'
import ReelPlayer, { playbackPermissionFor } from '../components/ReelPlayer'
import type { Reel } from '../types/reel'

/**
 * The clean reel screen (B55, ORDERS-2026-11-30 §2): the full-bleed clip, and nothing painted over it.
 *
 * What leaves the reader's screen: the clip count and the origin word, the channel-first line, the
 * trail readout, the per-tile captions, the framed tile chrome and the floating control row. Four
 * of those readouts are not deleted from the file -- they ride ONE constant below, `DEBUG_OVERLAY`,
 * which ships FALSE, and `tests/clean-screen.test.ts` grades the rendered absence while E12's
 * clean-screen screenshot stays the device truth. The player is B42/B58's file and is untouched here.
 *
 * What stays, RULED: the offline notice with the one repair a reader can act on (B43 -- an offline
 * screen is not this screen and must not be stranded without recovery), and the pull-down-on-the-
 * first-tile gesture, which is §3's own refresh and needs no button of its own to live.
 *
 * B56 (ORDERS-2026-11-30 §3) adds the HORIZONTAL plane: a clear swipe right opens the settings
 * screen through the router's own door, taking the path the route tree mounts -- this page names no
 * route of its own and mounts nothing. The answer to "which way did that drag go?" is the exported
 * sideways decision below, ONE home for both screens, reading a drag and nothing else: it pages no
 * tile, moves no cursor, and starts or stops no player. Paging stays the snap-scroll it already was.
 *
 * Strings ship in EN and AR together (AI_RULES.md), and this page keeps none of them: every label
 * is read from the one catalog, `src/i18n/messages.ts`, through `t()`. B28 wrote that catalog and
 * deleted the inline label table that used to sit in this file, so anything still English-or-Arabic
 * in here is a comment, not copy. B55 ADDS no words: the catalog pairs its deletions stop reading
 * leave use, they are not repointed, and the catalog ships byte-identical.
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
 * the iframe object is destroyed with the element. The tile ARRAY and the tail law are untouched --
 * this window bounds mounts, never rows.
 */
const MOUNT_WINDOW = 2

/**
 * The gesture threshold, in CSS pixels of downward travel on the scroller: how far a finger must
 * move from where it landed before this page calls the drag a pull-to-refresh. Named because that
 * number is a decision the product made, not a value to sprinkle through a handler.
 */
const SWIPE_DOWN_PX = 120

/**
 * The sideways threshold, in CSS pixels of travel across the scroller (B56): how far a finger must
 * move sideways before this page calls the drag a sideways request at all. Named for the same reason
 * as the number above it -- the value is a decision the product made, not a value to sprinkle through
 * a handler. A drag has to clear this threshold AND dominate the vertical axis, twice as far across
 * as it is down, before it counts: that is what keeps a paging swipe from ever being read as a route.
 */
const SWIPE_SIDE_PX = 50

/**
 * The ONE constant the ladder readouts ride (B55, §2's own words: the readouts move behind one
 * hidden flag, OFF BY DEFAULT at ship). The count, the origin word, the channel-first line and the
 * trail are diagnostic CODE, not copy: every word they render stays the catalog's, and this card
 * adds none. The definition below is whole-line byte-pinned FALSE by the instrument, so no sibling
 * spelling or truthy variant can smuggle a readout back onto the reader's screen; the rendered
 * absence is graded in `tests/clean-screen.test.ts` and E12's clean-screen screenshot is the device
 * truth. The trailing semicolon on this one line is the pinned byte -- the file keeps its
 * no-semicolon style everywhere else.
 */
const DEBUG_OVERLAY = false;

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
 * The sideways decision, exported so it can be graded without a mount -- the same species as the
 * decision above it, and the ONLY place in this app that reads a drag sideways. It answers one of
 * three words: `open` for a clear swipe right, `close` for a clear swipe left, `none` for anything
 * else. It decides NOTHING beyond that word: no tile is paged, no cursor moves, no player is started
 * or stopped, and no screen is named here -- the two screens decide what `open` and `close` mean, each
 * for its own side of the door. `none` is the common answer and it means the scroller keeps the drag.
 */
export function isSettingsSwipe(dxPx: number, dyPx: number): 'open' | 'close' | 'none' {
  if (Math.abs(dxPx) < SWIPE_SIDE_PX || Math.abs(dxPx) < 2 * Math.abs(dyPx)) return 'none'
  return dxPx > 0 ? 'open' : 'close'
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
 * The one ask the leave-a-tile-behind doorway accepts, as a pure function of four numbers so the
 * graded witness can fire the whole table with no mount and no box -- the mount-window decision
 * and the swipe predicates above are the species; this lane ships no DOM environment and D-14/B31
 * owns that door. THREE refusals, all load-bearing (ORDERS-2026-11-30 §4 gave the first two, §5's
 * settle law gives the third): a tile that is not the cursor may not yank the reader anywhere -- a
 * lookahead tile whose clip finished off-screen is nobody's journey -- the last tile of the queue
 * has no next to step into, and while the page's own settle answer says the snap is still
 * resolving under the reader's finger nothing here may move the box at all: the platform's snap
 * and this page's smooth call are two writers of one box, and the finger is the writer the reader
 * is touching. A refused advance is LOST and not queued -- the END report answers once, this page
 * arms no clock and holds no pending byte, so the reader sits on the finished clip until a hand
 * moves them. That price is ruled; E12's glass grades whether it is felt.
 */
export function advanceMove(index: number, current: number, next: number, settled: boolean): boolean {
  return next !== index && index === current && settled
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

export default function FeedPage() {
  const [result, setResult] = useState<FeedResult | null>(null)
  /** Which tile the reader is on. One number, owned by the page: the player never decides it. */
  const [activeIndex, setActiveIndex] = useState(0)
  /**
   * B58's two settle facts, both written by the ONE decoder below and nowhere else: whether the snap
   * has come to rest on a tile, and which tile the reader started leaving. The second is what releases
   * the previous clip at the START of the swipe rather than at the end of it -- mid-fling this page
   * holds two tiles mounted and no clip sounding.
   */
  const [settled, setSettled] = useState(true)
  const [leavingIndex, setLeavingIndex] = useState<number | null>(null)
  /**
   * The ONE scrolling box, held so the doorway below can ask IT to travel. B59 (ORDERS-2026-11-30
   * §4) owes this ref to a measured bug and not to a style: E11 finding B watched a clip end
   * fire the internal cursor for 8.4 seconds while the box never moved. Holding the element is what
   * lets the advance command a motion WITHOUT a second read of the offset -- the page keeps its
   * single offset reader, so the same decoder still answers who is in view and whether the snap has
   * come to rest, and B58's word runs over this motion exactly as it runs over a hand.
   */
  const scrollerRef = useRef<HTMLDivElement | null>(null)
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
  /** The router's own door (B56). One navigator in this page, asked by one gesture, for one path. */
  const navigate = useNavigate()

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
    // The pinned channel is read fresh each time the planner is built (mount, retry, refresh), so the
    // pick made on the settings screen is what the queue, the endless batches and a refresh draw from.
    const scoped = applyChannelPick(result.feed.reels, result.feed.channels, getSettings().channelPick)
    return createQueuePlanner(scoped.rows, scoped.channels)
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
   * Which tile is on screen, read from the scroller rather than guessed -- and B57 (ORDERS-2026-11-30
   * §5) makes the CSS and this arithmetic ONE law over ONE element with TWO consumers. The element's
   * own height class IS the page's step, and the height read below measures that very element: the
   * first tile of the box that carries the class. So the two sides are pinned as a pair, and a step
   * changed in one place reddens the other instead of drifting. The offset divided by that step says
   * which tile is in view, and the answer is ROUNDED and clamped -- a tile half-passed is the tile
   * ahead, never the one behind. Swipe up advances, swipe down returns, and this only listens: it
   * takes the position the browser already settled on and never moves the box, so no scroll method of
   * any spelling appears in this file. A tile the reader is leaving hands its player back inside the
   * player itself (its own screen-ownership report), so the page's job here is only to say which tile
   * may sound.
   */
  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const scroller = event.currentTarget
    const step = scroller.firstElementChild?.clientHeight ?? 0
    if (step <= 0) return
    const offsetPx = scroller.scrollTop
    const index = Math.min(Math.max(Math.round(offsetPx / step), 0), Math.max(queue.length - 1, 0))
    // ONE read of the offset answers BOTH questions -- which tile is in view, and whether the snap has
    // settled on it. B57's witness censuses the offset read at exactly one, so the settle answer is
    // derived from the same number rather than asked for a second time.
    const snapped = Math.abs(offsetPx - index * step) < 1
    // Only a REAL scroll unsettles the page. A tap or a drag that never moves the box fires no scroll
    // event, so it can no longer release the playing clip (that was the black-screen bug). While the
    // box is between snap points the tile the reader started on is the one being left.
    if (snapped) {
      setLeavingIndex(null)
    } else {
      setLeavingIndex((leaving) => leaving ?? activeIndex)
    }
    setSettled(snapped)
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
   * owns it, and the cursor jumps back to reel 0. B55 leaves it exactly ONE trigger on this screen:
   * the first-tile gesture this file's touch pair recognises -- §2 deleted the control and §3 keeps
   * the gesture as the refresh itself. Nothing is fetched here -- the card's law is that a refresh
   * is a local re-plan over
   * the rows the ladder already loaded, and the offline path stays B43's.
   */
  const refreshFeed = () => {
    if (planner === null) return
    setRefreshing(true)
    setSessionToken((token) => token + 1)
    setActiveIndex(0)
    // A refresh is a fresh start: nothing is mid-swipe, so reel 0 may play at once.
    setSettled(true)
    setLeavingIndex(null)
  }

  /**
   * The touch pair, and why a pair rather than a scroll report: at the top of the first tile there is
   * nothing above it to scroll into, so the scroller never answers for a drag that starts there, and a
   * sideways drag moves the scroller not at all. The page measures the drag and asks the two exported
   * decisions about it, the VERTICAL one first, so a refresh is never swallowed by a route (that order
   * is §3's, not a preference). A drag neither decision answers is left exactly where it was: no tile
   * is paged, nothing is decremented, and the reader is still standing on the clip they started on.
   */
  const touchStartY = useRef<number | null>(null)
  const touchStartX = useRef<number | null>(null)
  /** Which tile the finger LANDED on: a paging swipe that merely ends on reel 0 is not a
   *  pull-to-refresh, only a drag that began on reel 0 is. */
  const touchStartIndex = useRef<number>(0)

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    touchStartY.current = event.touches[0]?.clientY ?? null
    touchStartX.current = event.touches[0]?.clientX ?? null
    touchStartIndex.current = activeIndex
  }

  const onTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const startY = touchStartY.current
    const startX = touchStartX.current
    touchStartY.current = null
    touchStartX.current = null
    if (startY === null || startX === null) return
    const dy = (event.changedTouches[0]?.clientY ?? startY) - startY
    const dx = (event.changedTouches[0]?.clientX ?? startX) - startX
    if (isRefreshSwipe(touchStartIndex.current, dy)) refreshFeed()
    if (isSettingsSwipe(dx, dy) === 'open') navigate('/settings')
  }

  /**
   * THE ONE DOORWAY that leaves a tile behind (B59, ORDERS-2026-11-30 §4). Two doors enter here
   * and nothing else enters here: the failed-tile lever the player has always been handed, and the
   * platform's own report that a clip reached its end. The ask is decided by the pure predicate
   * above; then the BOX is moved, with the page's single smooth call -- the same motion a swipe
   * rides, so the offsets pass through the one offset reader and nothing has to be told twice --
   * and only THEN is the cursor commanded. That order is a leg and not a preference: E11 finding B
   * is the internal number advancing while the reader never travelled. Nothing in the body touches
   * the lifecycle: B58's word is computed from the same decoder and gives the tile being left its
   * release and the incoming tile its silence, exactly as it does for a hand.
   */
  const advancePast = (index: number) => {
    const next = Math.min(index + 1, Math.max(queue.length - 1, 0))
    // ONE ask answers for the WHOLE act, and everything that touches the screen sits inside its
    // block: a refused ask -- an off-screen tile whose clip ended, the last tile of the queue, or
    // a snap the reader's own finger is still resolving -- commands NOTHING at all, neither the box
    // nor the cursor. Commanding the cursor alone is E11's finding B re-injected: the array walking
    // for 8.4 observed seconds while the reader stayed put. A refusal is never held and retried:
    // the END report answers once and this page arms no clock, so a lost step waits for a hand.
    if (advanceMove(index, activeIndex, next, settled)) {
      const scroller = scrollerRef.current
      // No box, no journey: the element is the only thing that can carry a reader anywhere, and a
      // null here means the tile list is on screen in some other shape (offline, empty).
      if (scroller !== null) {
        // The step is measured with the IDENTICAL expression the decoder uses -- two consumers of
        // one spelling, never two spellings of one step -- and the guard is the decoder's guard
        // restated, so an unmeasurable box moves nobody rather than teleporting the cursor past it.
        const step = scroller.firstElementChild?.clientHeight ?? 0
        if (step <= 0) return
        const targetPx = next * step
        // The box's OWN smooth motion, to the next tile's own offset: the offsets pass through the
        // page's one offset reader exactly as a swipe's do, so the same decoder answers who is in
        // view and whether the snap has settled, and B58's word runs over an advance unchanged.
        scroller.scrollTo({ top: targetPx, behavior: 'smooth' })
        // The cursor FOLLOWS the box it just was carried to, never the other way round.
        setActiveIndex((current) => (current === index ? next : current))
        // Asking the tail for a batch is a request, not a claim: the planner sees either a cursor
        // that is nowhere near the end or a crossing it has already paid for, and appends nothing.
        growIfNeeded(next)
      }
    }
  }

  const feed = result?.feed ?? null
  const sourceKey: MessageKey | null =
    feed === null ? null : feed.origin === 'network' ? 'live' : feed.origin === 'cache' ? 'cache' : 'sample'
  const offline = result !== null && isOffline(result.trail)

  return (
    <section className="relative flex h-dvh w-full flex-col bg-black text-white">
      {DEBUG_OVERLAY && (
        /* The four ladder readouts, and the only place they exist in this file. Under the shipped
           FALSE none of it renders. The separator and the count are diagnostic CODE, not copy, and
           every word below is the catalog's own pair read through the page's Label. */
        <header className="shrink-0 px-3 py-2 text-xs leading-relaxed opacity-80">
          <div>
            {result === null ? (
              <Label k="loading" />
            ) : (
              <>
                {feed?.count ?? 0} ·{' '}
                {sourceKey === null ? null : <Label k={sourceKey} />}
              </>
            )}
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
      )}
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
        ref={scrollerRef}
      >
        {queue.map((reel, index) => {
          // The key carries the position because an endless tail repeats ids: once the feed has
          // all been shown, the reshuffle puts a clip on screen a second time, and a duplicate key
          // would let one tile answer for another. Position is stable for an array that only ever
          // grows at its end.
          return (
            <article key={`${index}-${reel.id}`} className="h-full snap-start snap-always">
              {/* B55 (ORDERS-2026-11-30 §2): the tile IS the player and nothing else. No still
                  surface, no captions, no framed chrome -- the clean screen. B57 (ORDERS-2026-11-30
                  §5) now rules the geometry OF THIS ELEMENT: the tile is ONE WHOLE VIEWPORT of the
                  scrolling box's own content, it snaps to its start edge, and its snap stop is pinned
                  to ALWAYS so a fling cannot pass a reel -- one swipe moves exactly one reel. The
                  partial-height step this element used to carry is GONE, not merely unused: a tile
                  shorter than the box leaves the next one peeking and lets the snap settle anywhere.
                  The letterbox frame the player used to carry is GONE here (B58): this tile IS the
                  frame, so the clip fills the tile and the tile is the step. */}
              {isPlayerMounted(activeIndex, index) && (
                <ReelPlayer
                  active={index === activeIndex}
                  onEnded={() => advancePast(index)}
                  onSkip={() => advancePast(index)}
                  permission={playbackPermissionFor(index, activeIndex, leavingIndex, settled)}
                  preloadNext={index === activeIndex + LOOKAHEAD}
                  reelId={reel.id}
                />
              )}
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
