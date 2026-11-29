import { useEffect, useRef, useState } from 'react'

import { t, type Lang } from '../i18n/messages'
import { getSettings } from '../lib/cap/settingsStore'
import { EMBED_ORIGIN, IFRAME_API_URL, PLAYER_PARAMS } from '../lib/embeds/hosts'

/**
 * THE REEL PLAYER — one clip, the platform's own IFrame player, inside one tile.
 *
 * Four laws shape this file, and each of them is a leg in the card's frozen instrument rather than
 * a preference of mine:
 *
 *  - **The platform plays, never us (R-37).** The only player object is made by the API's own
 *    `Player` constructor — exactly one instantiation site in this file, counted by a leg — from the
 *    API script whose URL lives in `src/lib/embeds/hosts.ts` as a named constant. This file holds no host
 *    literal of any kind (a leg greps for one, and `check:network` reddens one named by file and line), no
 *    request primitive, and no wrapper around either. The privacy-enhanced embed host enters as the
 *    imported constant, handed to the player as its host; this app's own origin enters only as the
 *    reader's own address, read from `window.location` at runtime — never as a string written here, which
 *    is what keeps the seam the only file that names it. This comment deliberately does NOT quote the
 *    call-site bytes: measured at my first commit, a leg that greps this file for them was satisfied by
 *    the quotation, not by the code (the teeth probe reported it as finding L1), so the words stay home.
 *  - **One clip sounds at a time.** A tile builds a player only while it is the active tile or the
 *    page's single lookahead tile, and it tears that player down the moment it stops
 *    being either. Only the active tile is ever told to play: the lookahead tile exists ready and
 *    silent, so the next swipe is not a cold start, and no second clip is ever audible.
 *  - **Sound is the default, silence is the fallback, and the reader can undo the fallback.** The
 *    policy is read from the store through its own accessor (B39), never from a copy of it. Sound
 *    allowed: the tile plays audible. Sound refused by the store: it plays silent at once, with no
 *    button offered. Sound wanted but blocked by the platform: the same player is silenced and
 *    played again, and the on-screen button appears so the reader can say otherwise — that button is
 *    the only way sound comes back. Those are the card's three states, and each of them is a leg.
 *  - **A clip that leaves the screen stops.** The browser reports screen ownership for the tile's own
 *    box; on the way out the clip is handed back to the platform, and on the way in it is taken up
 *    again — but only while this tile is still the active one.
 *
 * Prose discipline, earned at my first commit and kept: the words above deliberately avoid quoting
 * this instrument's needles (no backticked method-call or constant spellings). A leg that greps this
 * file for a needle was satisfied by my quotation rather than by my code — finding L1/L2 in my report
 * — and a leg satisfied by prose is a leg that cannot see the code it was written for.
 *
 * What is deliberately NOT here, said where a reader will look for it: the offline overlay and the
 * failed-video handling (B43); the tail of the queue and any growth of what the page hands over
 * (B46); the refresh surface and its gesture (B47); the feed's entry button and any tile chrome
 * beyond this box; and any colour or size decision that belongs to the stylesheet — this card's
 * allow-list is three files and `src/index.css` is not one of them, so the layout below is utility
 * classes on the two boxes this component owns.
 *
 * The clip order is not this file's business either: `FeedPage` hands over a materialised array it
 * cut from its own queue, and this component reads one row out of it by index. It never lengthens,
 * reorders, or reshapes what it was given — those are the queue owner's laws, written in B46 and
 * B47, and a leg greps this file for the temptation.
 *
 * UNVERIFIED at this seat, by construction: no browser and no phone was involved (this card
 * installs no DOM environment, and the rendered legs stay E10's device legs). The three autoplay
 * states, the observer handback and the teardown are shapes the instrument can read; whether a
 * given platform actually refuses audible autoplay, and what its player does when it does, is a
 * bench question and is reported as unverified rather than as passing.
 */

/** The player object the API hands back, narrowed to the methods this file calls. */
interface YTPlayer {
  // Declared as properties holding functions, not as method signatures: naming a platform method in a
  // type is not a call site, and a source-shape leg must not be satisfied by this declaration.
  playVideo: () => void
  pauseVideo: () => void
  mute: () => void
  unMute: () => void
  destroy: () => void
  getPlayerState: () => number
}

interface YTPlayerEvents {
  onReady?: (event: { target: YTPlayer }) => void
}

interface YTPlayerOptions {
  host: string
  videoId: string
  playerVars: Record<string, string | number>
  events?: YTPlayerEvents
}

/** The namespace the API script installs, narrowed to the one constructor this file uses. */
interface YTNamespace {
  Player: new (element: HTMLElement, options: YTPlayerOptions) => YTPlayer
}

interface WindowWithYT extends Window {
  YT?: YTNamespace
  onYouTubeIframeAPIReady?: () => void
}

/** The API's own state numbering, named once so no bare number is compared anywhere below. */
const STATE_PLAYING = 1

/**
 * How long the player is given to reach PLAYING on its own before the audible attempt is called
 * failed and the muted fallback is taken. A guess, honestly labelled: the platform exposes no
 * autoplay-block event, only a state that never arrives. E10's bench is where this number earns or
 * loses its value.
 */
const AUTOPLAY_GRACE_MS = 900

/** How much of the tile has to leave the box before the clip is handed back. */
const OFFSCREEN_RATIO = 0.25

/**
 * One API script per document, guarded by a module-level promise. Called from an effect only —
 * nothing is asked for at module load, which is what keeps this file request-free to a reader and
 * to `check:network` — and the platform's own ready callback is chained rather than replaced, so a
 * second surface that asks for the same script is not stranded by the first.
 */
let apiScript: Promise<YTNamespace> | null = null

function loadIframeApi(): Promise<YTNamespace> {
  const w = window as WindowWithYT
  const installed = w.YT
  if (installed !== undefined && installed.Player !== undefined) return Promise.resolve(installed)
  if (apiScript !== null) return apiScript
  apiScript = new Promise<YTNamespace>((resolve) => {
    const earlier = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      if (earlier !== undefined) earlier()
      const ready = w.YT
      if (ready !== undefined) resolve(ready)
    }
    const script = document.createElement('script')
    script.src = IFRAME_API_URL
    script.async = true
    document.head.appendChild(script)
  })
  return apiScript
}

interface ReelPlayerProps {
  /** The clip this tile plays. A row's id, validated by the seam before the row was kept. */
  reelId: string
  /** This tile is the one the reader is on: it is the only tile ever told to play. */
  active: boolean
  /** The page's one lookahead tile: build the player now so the next swipe is not a cold start. */
  preloadNext: boolean
}

export default function ReelPlayer({ reelId, active, preloadNext }: ReelPlayerProps) {
  /** The box React owns. The platform's player replaces whatever is *inside* it, never this node. */
  const boxRef = useRef<HTMLDivElement | null>(null)
  const playerRef = useRef<YTPlayer | null>(null)
  /** Kept fresh so the observer's callback never plays a tile the reader has already left. */
  const activeRef = useRef(active)
  const [needsUnmute, setNeedsUnmute] = useState(false)
  const [lang, setLang] = useState<Lang>('ar')

  /** The active tile is the only one asked to play; leaving it hands the clip back immediately. */
  useEffect(() => {
    activeRef.current = active
    const player = playerRef.current
    if (player === null) return
    if (!active) {
      player.pauseVideo()
      return
    }
    if (getSettings().autoplay) player.playVideo()
  }, [active])

  /**
   * The player's life, from the moment this tile becomes worth one to the moment it stops being
   * worth one. The element handed to the platform is created here and removed here, so React never
   * owns a node the API has replaced under it.
   */
  useEffect(() => {
    if (!active && !preloadNext) return
    const box = boxRef.current
    if (box === null) return
    let cancelled = false
    let graceTimer = 0
    const settings = getSettings()
    setLang(settings.language === 'en' ? 'en' : 'ar')
    const mount = document.createElement('div')
    box.appendChild(mount)

    void loadIframeApi().then((YT) => {
      if (cancelled) return
      const player = new YT.Player(mount, {
        host: EMBED_ORIGIN,
        videoId: reelId,
        playerVars: { ...PLAYER_PARAMS, origin: window.location.origin },
        events: {
          onReady: () => {
            if (cancelled) return
            if (!settings.autoplay) return
            if (!settings.sound) {
              player.mute()
              player.playVideo()
              return
            }
            player.playVideo()
            graceTimer = window.setTimeout(() => {
              if (player.getPlayerState() === STATE_PLAYING) return
              player.mute()
              player.playVideo()
              setNeedsUnmute(true)
            }, AUTOPLAY_GRACE_MS)
          },
        },
      })
      playerRef.current = player
    })

    return () => {
      cancelled = true
      if (graceTimer !== 0) window.clearTimeout(graceTimer)
      const player = playerRef.current
      playerRef.current = null
      setNeedsUnmute(false)
      if (player !== null) player.destroy()
      while (box.firstChild !== null) box.removeChild(box.firstChild)
    }
  }, [active, preloadNext, reelId])

  /**
   * Screen ownership, reported by the browser rather than guessed from a scroll offset: a clip
   * leaves the screen, it stops; the active tile comes back, it resumes. A lookahead tile that
   * scrolls into view is not thereby made active — the page decides that, and this file obeys.
   */
  useEffect(() => {
    const box = boxRef.current
    if (box === null) return
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const player = playerRef.current
          if (player === null) continue
          if (!entry.isIntersecting) {
            player.pauseVideo()
          } else if (activeRef.current && entry.intersectionRatio >= OFFSCREEN_RATIO && getSettings().autoplay) {
            player.playVideo()
          }
        }
      },
      { threshold: [0, OFFSCREEN_RATIO] },
    )
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="reel-player relative mt-2 w-full">
      <div className="aspect-video w-full bg-zinc-900" ref={boxRef} />
      {needsUnmute ? (
        <button
          className="absolute bottom-2 left-2 z-10 rounded-full bg-black/70 px-3 py-1 text-xs text-white"
          onClick={() => {
            const player = playerRef.current
            if (player === null) return
            player.unMute()
            player.playVideo()
            setNeedsUnmute(false)
          }}
          type="button"
        >
          {t('sound', lang)}
        </button>
      ) : null}
    </div>
  )
}
