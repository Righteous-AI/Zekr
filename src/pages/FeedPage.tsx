import { useEffect, useMemo, useState, type UIEvent } from 'react'
import { buildQueue, loadFeed, posterUrl, usesChannelFirst, type FeedResult } from '../lib/api'
import { t, type MessageKey } from '../i18n/messages'
import ReelPlayer from '../components/ReelPlayer'

/**
 * Temporary render of whatever the ladder produced.
 *
 * The card design, the sanctioned YouTube embed player and the offline card belong to the B
 * steps. This page exists so the startup ladder is observable: it shows where the clips came
 * from, and it shows the bundled sample when there is no network and no cached copy.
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

/** The list screen renders this many clips; the reader swipes through them one tile at a time. */
const PAGE = 40

/**
 * The preload window, in tiles: exactly the tile AFTER the active one builds a player, and no tile
 * further than that does. Widening it is B46's law about the tail, not a knob to turn here.
 */
const LOOKAHEAD = 1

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
  }, [])

  const queue = useMemo(() => {
    if (result?.feed == null) return []
    return buildQueue(result.feed.reels, result.feed.channels).slice(0, PAGE)
  }, [result])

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
    if (index !== activeIndex) setActiveIndex(index)
  }

  const feed = result?.feed ?? null
  const sourceKey: MessageKey | null =
    feed === null ? null : feed.origin === 'network' ? 'live' : feed.origin === 'cache' ? 'cache' : 'sample'

  return (
    <section className="flex h-dvh w-full flex-col bg-black text-white">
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
      <div className="min-h-0 flex-1 overflow-y-auto snap-y snap-mandatory" onScroll={onScroll}>
        {queue.map((reel, index) => {
          // Empty means the id is not a video id, so no poster request is built for it at all.
          const poster = posterUrl(reel.id)
          return (
            <article key={reel.id} className="min-h-[70vh] snap-start border-b border-zinc-800 p-3">
              {/* The poster stays the tile's still surface: the guard owns the page's one `img`, and
                  it is what a reader sees before a player exists at all. The player mounts BESIDE it,
                  built only for the active tile and for the single tile this page looks ahead to --
                  the platform's own player, from the hosts table, for a clip this queue chose. */}
              <PosterSlot poster={poster} />
              <ReelPlayer
                active={index === activeIndex}
                preloadNext={index === activeIndex + LOOKAHEAD}
                reelId={reel.id}
              />
              <h2 className="mt-2 text-base font-medium">{reel.title}</h2>
              <p className="mt-1 text-xs opacity-70">{reel.channel}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
