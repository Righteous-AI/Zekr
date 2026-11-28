import { useEffect, useMemo, useState } from 'react'
import { buildQueue, loadFeed, posterUrl, usesChannelFirst, type FeedResult } from '../lib/api'
import { t, type MessageKey } from '../i18n/messages'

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

/** The list screen renders this many clips; paging is a later step. */
const PAGE = 40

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

export default function FeedPage() {
  const [result, setResult] = useState<FeedResult | null>(null)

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

  const feed = result?.feed ?? null
  const sourceKey: MessageKey | null =
    feed === null ? null : feed.origin === 'network' ? 'live' : feed.origin === 'cache' ? 'cache' : 'sample'

  return (
    <section className="flex h-dvh w-full flex-col bg-black text-white">
      <header className="shrink-0 px-3 py-2 text-xs leading-relaxed opacity-80">
        <div>
          {result === null ? <Label k="loading" /> : `${feed?.count ?? 0} · ${sourceKey ? <Label k={sourceKey} /> : ''}`}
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
      <div className="min-h-0 flex-1 overflow-y-auto snap-y snap-mandatory">
        {queue.map((reel) => {
          // Empty means the id is not a video id, so no poster request is built for it at all.
          const poster = posterUrl(reel.id)
          return (
            <article key={reel.id} className="min-h-[70vh] snap-start border-b border-zinc-800 p-3">
              {/* Poster only: the sanctioned YouTube embed player replaces this tile in the next
                  step, and nothing here can load a video from any other source. */}
              <PosterSlot poster={poster} />
              <h2 className="mt-2 text-base font-medium">{reel.title}</h2>
              <p className="mt-1 text-xs opacity-70">{reel.channel}</p>
            </article>
          )
        })}
      </div>
    </section>
  )
}
