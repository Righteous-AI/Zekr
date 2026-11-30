import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import {
  getSettings,
  subscribeSettings,
  updateSettings,
  RESOLUTIONS,
  type Resolution,
  type Settings,
  type Theme,
} from '../lib/cap/settingsStore'
import { loadFeed } from '../lib/api'
import { t } from '../i18n/messages'
import { isSettingsSwipe } from './FeedPage'
import type { ChannelRow } from '../types/reel'

/**
 * THE SETTINGS SCREEN — operator item 2's UI half, and the only place in this app that offers a
 * channel picker.
 *
 * Three laws shape this file, and each of them is a leg someone fires rather than a preference of
 * mine:
 *
 *  - **The store is the only persistence door.** Every read is `getSettings()`, every write is
 *    `updateSettings(patch)`. No page touches web storage by name or by hand — the file that owns it is
 *    `src/lib/cap/settingsStore.ts` (B39), and this card fires its own zero-global leg over
 *    `src/pages/` to prove it. That leg lives HERE because the shipped fence leg cannot see this
 *    directory at all: its scan is `src/lib/` minus `cap/` (`tests/network-fence.test.ts:355`).
 *    The fence-side widening is B48's, measured and cut as its own card, not quietly borrowed here.
 *  - **The screen holds no strings.** Six of B40's catalog keys carry every word the user reads —
 *    `settings`, `autoplay`, `sound`, `theme`, `language`, `channel` — plus the option names
 *    `light` / `dark` / `system` and `english` / `arabic`, all through `t()`. **No Arabic is typed
 *    in this file**: the halves live in the catalog and are guarded byte-for-byte by B34's golden,
 *    so a retype here would be a second, unguarded copy of a string that has display-identical,
 *    byte-different twins.
 *  - **The theme leaves this file as an attribute, not a colour.** The setting is written to
 *    `data-theme` on the document root and `src/index.css` answers it with tokens. This component
 *    decides no colour of its own, which is the only reason the same hook still holds when B42's
 *    player and the feed chrome land.
 *
 * What this screen deliberately does not do, said where a reader will look for it:
 *
 * **B52 AMENDS the feed-read law** this header wrote for B41. What still does not happen here: no
 * player is started, no cache is hand-read, no channel is invented, no word is added, and there is
 * still no entry button in the feed — that chrome is B51's landing, so the route stays reachable by
 * hash (`#/settings`), which is how QA reaches it today. What DOES happen now, because E10 AMBER-3
 * ordered it: the screen reads the feed, exactly once, through the ladder's own door. A picker whose
 * only supply was an empty prop default is a control pretending to exist, and E10 measured exactly
 * that — one option on the whole screen, and a `channelPick` that changed nothing anywhere.
 *
 * B56 (ORDERS-2026-11-30 §3) adds the way back out: this screen carries its OWN touch pair and asks
 * the feed page's exported sideways decision the same question the feed asks it, honouring only the
 * `close` answer with one step back. The two doors stay exclusive -- the feed opens this screen, this
 * screen never opens itself -- and a page-to-page import is ruled lawful for exactly that reason:
 * two classifiers would be two opinions about one drag, and nothing here imports the other screen.
 *
 * The read is ONE call through the same seam the feed screen already rides, and which rung answers
 * it is that seam's decision rather than this screen's: no second path to the payload opens here.
 * A list handed in by a caller still outranks what the screen reads, so a pre-B52 caller keeps the
 * picker it had.
 */

/** One choice in the picker. `id` is exactly what the store keeps as `channelPick`. */
interface ChannelOption {
  id: string
  /** Optional display name. With no name the id is shown as-is; this file never guesses one. */
  name?: string
}

interface SettingsPageProps {
  /**
   * The channels a user may pin, supplied by whoever knows them.
   *
   * Since B52 this is an OVERRIDE rather than the only supply: pass it and it outranks the list the
   * screen reads for itself; leave it out and the picker is still populated. It stays a prop with an
   * empty default rather than a constant, for every reason below this line.
   *
   * A prop with an empty default, not a constant in this file: the only channel lists this build
   * knows about arrive with the feed (B42's card), and the bundled sample ships none of them
   * (`tests/data-truth.test.ts:186` pins `channels` at zero rows). Anything typed here would be
   * invented data the moment it disagreed with the seam. Supplied or not, the picker still does
   * its job: it always offers "no pin", and whatever the store already holds stays visible and
   * clearable even when no list was passed at all.
   */
  channels?: readonly ChannelOption[]
}

/**
 * The picker's ONE doorway (B52): the payload's channel rows in, the screen's options out.
 *
 * Pure and total — no read, no store, no sort, nothing synthesised. An id is the row's own
 * `channelId`, which is exactly what the store keeps as a pin; a label is the row's own display
 * name, trimmed, and that trim is the only string work this file does. Empty in means empty out,
 * which is what keeps a feed that carries no channels showing the placeholder ALONE instead of an
 * invented list (the bundled sample's zero-channel truth is pinned by `tests/data-truth.test.ts`).
 * Order is the payload's order: any newest-first law lives with the queue builder, not here.
 */
export function channelOptions(rows: readonly ChannelRow[]): ChannelOption[] {
  return rows.map((row) => ({ id: row.channelId, name: row.channel.trim() }))
}

/** The prop default, NAMED so its identity is stable: a fresh literal each render would re-arm the supply effect. */
const NO_CHANNELS: readonly ChannelOption[] = []

const THEMES: readonly Theme[] = ['system', 'light', 'dark']
const LANGUAGES = ['ar', 'en'] as const

/** Which catalog key names each option. The words are B40's; this map only points at them. */
const THEME_KEYS = { system: 'system', light: 'light', dark: 'dark' } as const
const LANGUAGE_KEYS = { ar: 'arabic', en: 'english' } as const

export default function SettingsPage({ channels: passedChannels = NO_CHANNELS }: SettingsPageProps) {
  // The store is read once to mount and never copied into a second source of truth afterwards.
  const [settings, setSettings] = useState<Settings>(() => getSettings())

  // ...and every later change arrives through the subscription, so another writer (B42's player, a
  // second surface) repaints this screen instead of contradicting it. The unsubscribe is the
  // cleanup: leaving the route cannot strand a listener in the store's Set.
  useEffect(() => subscribeSettings(setSettings), [])

  // The theme hook. This is the whole of what the theme setting does in this card: it puts the
  // decided value on the document root and gets out of the way. `system` is written as `system`
  // and resolved by `index.css` against the device preference, which keeps a platform global
  // (`matchMedia`) out of a screen whose card law is that screens touch no platform globals.
  useEffect(() => {
    const root = document.documentElement
    root.setAttribute('data-theme', settings.theme)
    return () => {
      root.removeAttribute('data-theme')
    }
  }, [settings.theme])

  // B52 supply (E10 AMBER-3): the channels the feed actually carries. ONE call, in the hook pair
  // this screen already runs, through the seam's own door — which rung of the ladder answers is the
  // seam's business, and this screen opens no second path to the payload. A passed prop means the
  // caller knows better, so the read is skipped entirely; a payload that carries nothing leaves the
  // picker placeholder-only rather than inventing rows to fill it.
  const [supplied, setSupplied] = useState<ChannelOption[]>([])

  useEffect(() => {
    if (passedChannels.length > 0) return
    let alive = true
    void loadFeed().then((result) => {
      if (alive) setSupplied(channelOptions(result.feed === null ? [] : result.feed.channels))
    })
    return () => {
      alive = false
    }
  }, [passedChannels])

  /** The catalog's own two languages; anything the store holds that is not one of them reads AR. */
  const lang: 'ar' | 'en' = settings.language === 'en' ? 'en' : 'ar'

  // A pin the supplied list does not know is appended rather than dropped, so a stored value is
  // never invisible — a picker that silently displays "no pin" while the store holds an id would
  // be this screen lying about the settings it is supposed to edit.
  const channels = passedChannels.length > 0 ? passedChannels : supplied
  const options: ChannelOption[] = [...channels]
  if (settings.channelPick !== null && !options.some((channel) => channel.id === settings.channelPick)) {
    options.push({ id: settings.channelPick })
  }

  // B56 (§3): the closing half of the gesture pair. The screen measures its own drag and asks the
  // feed's exported decision about it, acting on the `close` answer alone: one step back out of the
  // route it was reached by, no path named here, and no opening of itself.
  const navigate = useNavigate()
  const touchStartX = useRef<number | null>(null)
  const touchStartY = useRef<number | null>(null)

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    touchStartX.current = event.touches[0]?.clientX ?? null
    touchStartY.current = event.touches[0]?.clientY ?? null
  }

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const startX = touchStartX.current
    const startY = touchStartY.current
    touchStartX.current = null
    touchStartY.current = null
    if (startX === null || startY === null) return
    const dx = (event.changedTouches[0]?.clientX ?? startX) - startX
    const dy = (event.changedTouches[0]?.clientY ?? startY) - startY
    if (isSettingsSwipe(dx, dy) === 'close') navigate(-1)
  }

  return (
    <main
      className="settings-screen"
      dir={lang === 'ar' ? 'rtl' : 'ltr'}
      onTouchEnd={onTouchEnd}
      onTouchStart={onTouchStart}
    >
      <h1>{t('settings', lang)}</h1>

      <section className="settings-group">
        <label className="settings-row">
          <span>{t('autoplay', lang)}</span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.autoplay}
            onChange={(event) => updateSettings({ autoplay: event.target.checked })}
          />
        </label>

        <label className="settings-row">
          <span>{t('sound', lang)}</span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.sound}
            onChange={(event) => updateSettings({ sound: event.target.checked })}
          />
        </label>
      </section>

      <fieldset className="settings-group">
        <legend>{t('theme', lang)}</legend>
        {THEMES.map((theme) => (
          <label className="settings-row" key={theme}>
            <span>{t(THEME_KEYS[theme], lang)}</span>
            <input
              type="radio"
              name="theme"
              value={theme}
              checked={settings.theme === theme}
              onChange={() => updateSettings({ theme })}
            />
          </label>
        ))}
      </fieldset>

      <fieldset className="settings-group">
        <legend>{t('language', lang)}</legend>
        {LANGUAGES.map((code) => (
          <label className="settings-row" key={code}>
            <span>{t(LANGUAGE_KEYS[code], lang)}</span>
            <input
              type="radio"
              name="language"
              value={code}
              checked={lang === code}
              onChange={() => updateSettings({ language: code })}
            />
          </label>
        ))}
      </fieldset>

      <section className="settings-group">
        <label className="settings-row">
          <span>{t('captions', lang)}</span>
          <input
            type="checkbox"
            role="switch"
            checked={settings.captions}
            onChange={(event) => updateSettings({ captions: event.target.checked })}
          />
        </label>

        <label className="settings-row" htmlFor="zekr-resolution">
          <span>{t('resolution', lang)}</span>
          <select
            id="zekr-resolution"
            value={settings.resolution}
            onChange={(event) => updateSettings({ resolution: event.target.value as Resolution })}
          >
            {RESOLUTIONS.map((value) => (
              <option value={value} key={value}>
                {value === 'auto' ? t('auto', lang) : `${value}p`}
              </option>
            ))}
          </select>
        </label>
      </section>

      <section className="settings-group">
        <label className="settings-row" htmlFor="zekr-channel-pick">
          <span>{t('channel', lang)}</span>
          {/*
            `''` in the widget is the store's `null`: every channel, which is what B39's law literal
            means by "all". Its label reuses the field's own key because B40's catalog has no
            "all channels" string and this card may not add one — `src/i18n/messages.ts` is one of
            the thirteen protected digests here. The right fix is a catalog key cut by a card that
            owns that file; it is named in my report rather than smuggled in as an English literal
            inside a screen that has sworn off holding strings.
          */}
          <select
            id="zekr-channel-pick"
            value={settings.channelPick ?? ''}
            onChange={(event) =>
              updateSettings({ channelPick: event.target.value === '' ? null : event.target.value })
            }
          >
            <option value="">{t('allChannels', lang)}</option>
            {options.map((channel) => (
              <option value={channel.id} key={channel.id}>
                {channel.name ?? channel.id}
              </option>
            ))}
          </select>
        </label>
      </section>
    </main>
  )
}
