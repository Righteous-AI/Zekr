/**
 * B43 — the reel's unhappy states, graded in the node environment.
 *
 * No DOM library is installed in this lane and this card installs none (D-14/B31 owns that door),
 * so the three kinds of leg available here are the three the card named, and each is used where it
 * can actually see something:
 *
 *  - a FAKE-TIMER leg for the dwell: the two seconds are the operator-visible promise, and fake
 *    timers are the only legal way to grade 2 s without spending 2 s per run. Boundary on both
 *    sides (not-fired at AUTO_SKIP_MS - 1, fired at exactly it), plus the cancel, plus a delay that
 *    is demonstrably the parameter rather than a second copy of the number.
 *  - a RENDERED leg for the notice's words: `renderToStaticMarkup` on the component that owns them,
 *    compared BYTE-WISE against `MESSAGES` — exactly the catalog golden's method, which is what
 *    "never retyped" means when anyone can check it.
 *  - SOURCE-SHAPE legs for the wiring the other two cannot reach: which file the offline marker is
 *    read from, that the retry's only lever is the ladder's own dependency, that the failure enters
 *    only through the platform's report, and that the dwell is armed on the active tile alone.
 *
 * WHAT THIS FILE DOES NOT GRADE, named so nobody reads it as graded: any rendered behaviour on a
 * real surface — the overlay appearing, the retry actually refetching, the still standing in for a
 * deleted clip, the tile actually advancing (E10's device legs are those judges), the platform's
 * error codes, and whether `trail[0]` is the byte the live seam writes on a real device (leg
 * "the marker this page reads" compares this page against the seam's SOURCE, which is the strongest
 * statement available without a network).
 */

import { readdirSync, readFileSync } from 'node:fs'
import { relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AUTO_SKIP_MS, failedPosterFor, scheduleFailedSkip } from '../src/components/ReelPlayer'
import { OfflineNotice, isOffline } from '../src/pages/FeedPage'
import { MESSAGES } from '../src/i18n/messages'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const playerSource = read('../src/components/ReelPlayer.tsx')
const pageSource = read('../src/pages/FeedPage.tsx')
const seamSource = read('../src/lib/api.ts')

/** Every file under `src/`, repo-relative, whatever its extension. */
function srcFiles(root = fileURLToPath(new URL('../src/', import.meta.url))): string[] {
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
      entry.isDirectory() ? walk(`${dir}/${entry.name}`) : [`${dir}/${entry.name}`],
    )
  return walk(root).map((abs) => `src/${relative(root, abs)}`)
}

afterEach(() => {
  vi.useRealTimers()
})

describe('the failed clip dwell (B43)', () => {
  // The one number the reader feels. Pinned by name AND value at the freeze: unlike the autoplay
  // grace (a platform-race guess E10's bench re-tunes), this dwell is a promise in the card text.
  it('AUTO_SKIP_MS is the two seconds the card promises, as a number', () => {
    expect(AUTO_SKIP_MS).toBe(2000)
  })

  it('a failed tile asks to move on at exactly AUTO_SKIP_MS, and not one millisecond earlier', () => {
    vi.useFakeTimers()
    const asked: string[] = []
    scheduleFailedSkip(() => asked.push('ask'))

    vi.advanceTimersByTime(AUTO_SKIP_MS - 1)
    expect(asked, 'one ms short of the dwell is not the dwell').toEqual([])

    vi.advanceTimersByTime(1)
    expect(asked, 'the last millisecond is the whole difference').toEqual(['ask'])
  })

  it('leaving the tile cancels the dwell, so a tile nobody is looking at never moves the reader', () => {
    vi.useFakeTimers()
    const asked: string[] = []
    const cancel = scheduleFailedSkip(() => asked.push('ask'))

    vi.advanceTimersByTime(1000)
    cancel()
    vi.advanceTimersByTime(AUTO_SKIP_MS * 5)
    expect(asked, 'a cancelled dwell must never fire').toEqual([])
  })

  it('the wait honours the delay it is handed, so the default is the constant and not a second copy of it', () => {
    vi.useFakeTimers()
    const asked: string[] = []
    scheduleFailedSkip(() => asked.push('ask'), 100)

    vi.advanceTimersByTime(99)
    expect(asked, 'a 100 ms request must not wait two seconds').toEqual([])
    vi.advanceTimersByTime(1)
    expect(asked).toEqual(['ask'])
  })
})

describe('the offline decision (B43)', () => {
  // The seam never throws: offline is a line in its report, not an exception. The rung order is the
  // contract here — the network rung is trail[0], the fallback rungs are history after it.
  it('only a trail that OPENS with the failed-network line of the seam is offline', () => {
    for (const trail of [
      ['network failed (TypeError: Failed to fetch)'],
      ['network failed (AbortError)', 'cached copy · 40 clips · generated today'],
      ['network failed (http-503)', 'bundled sample · 30 clips (no cached copy yet)'],
    ]) {
      expect(isOffline(trail), `${trail[0]} is the reader being offline`).toBe(true)
    }
    for (const trail of [
      [],
      ['network 200 · 10763 clips'],
      ['network 304 · unchanged'],
      ['cached copy · 40 clips · generated unknown'],
      ['sample:30 (forced)'],
      // The trap: the same words later in the report are history, not the state. The ladder writes
      // the network rung first, so a failure in a later slot is not this reader's screen.
      ['network 200 · 40 clips', 'network failed (TypeError: Failed to fetch)'],
    ]) {
      expect(isOffline(trail), `${JSON.stringify(trail)} is not offline`).toBe(false)
    }
  })

  it('the marker this page reads is the byte the seam actually writes', () => {
    // Cross-file byte check: the page's marker and the seam's report are the same string, or the
    // overlay goes blind on a real device and nothing in the suite notices.
    expect(seamSource).toContain('`network failed (${refresh.reason})`')
    expect(pageSource).toContain("const OFFLINE_TRAIL_MARKER = 'network failed'")
  })

  it('the page reads that report and grows no error handling around it', () => {
    // The card's law: `loadFeed` never throws, so a catch here is theater -- and worse than
    // theater, because it would look like offline handling while the real signal went unread.
    expect(pageSource).not.toContain('try {')
    expect(pageSource).not.toContain('.catch(')
    expect(pageSource).toContain('const offline = result !== null && isOffline(result.trail)')
    expect(pageSource).toContain('trail[0] !== undefined && trail[0].startsWith(OFFLINE_TRAIL_MARKER)')

    // And the notice is painted under that flag ALONE: a surface that shows the offline line
    // whatever the report says is a surface that tells the reader lies about their connection.
    const from = pageSource.indexOf('{offline && (')
    expect(from, 'the overlay is conditioned on the offline flag and nothing else').toBeGreaterThan(-1)
    const overlay = pageSource.slice(from, pageSource.indexOf('</div>', from))
    expect(overlay).toContain('<OfflineNotice />')
    expect(overlay).toContain('onClick={retryFeed}')
  })
})

describe('the offline notice (B43)', () => {
  it('the notice carries both halves of the catalog pair, byte for byte, and nothing else', () => {
    const html = renderToStaticMarkup(<OfflineNotice />)
    expect(html).toContain(MESSAGES.offline.en)
    expect(html).toContain(MESSAGES.offline.ar)
    expect(html.match(/<p/g) ?? [], 'two lines, one per language').toHaveLength(2)
    expect(html).toContain('dir="rtl"')
    // The notice is the line; the control is the page's. Neither grows a copy of the other's words.
    expect(html).not.toContain(MESSAGES.retry.en)
    expect(html).not.toContain('<button')
    expect(html).not.toContain('<img')
  })

  it('the offline line has exactly one copy in src/: the catalog', () => {
    const files = srcFiles()
    expect(files.length, 'the walk found the source tree').toBeGreaterThan(10)
    const carriers = files.filter((f) => read(`../${f}`).includes(MESSAGES.offline.ar))
    expect(carriers, 'the Arabic half of the offline pair may live in the catalog only').toEqual([
      'src/i18n/messages.ts',
    ])
  })

  it('the retry control is the handler of the page itself over the catalog pair, and one fetch path only', () => {
    expect(pageSource).toContain('const retryFeed = () => {')
    expect(pageSource).toContain('onClick={retryFeed}')

    const from = pageSource.indexOf('<button')
    const button = pageSource.slice(from, pageSource.indexOf('</button>', from))
    expect(button, 'the control is a real button').toContain('<button')
    expect(button).toContain("t('retry', 'en')")
    expect(button).toContain("t('retry', 'ar')")
    expect(button).toContain('onClick={retryFeed}')

    // Retry re-runs the shipped ladder and nothing else: one loadFeed call site in the page, and the
    // handler's only lever is the dependency of the effect that owns it.
    expect((pageSource.match(/loadFeed\(/g) ?? []).length, 'one fetch path, not two').toBe(1)
    expect(pageSource).toContain('setReloadToken((token) => token + 1)')
    expect(pageSource).toContain('}, [reloadToken])')
  })
})

describe('a clip that will not play (B43)', () => {
  it('the stand-in is the still the seam builds for the same id, and nothing for a value that is not an id', () => {
    expect(failedPosterFor('abc12345678')).toBe('https://i.ytimg.com/vi/abc12345678/hqdefault.jpg')
    for (const notAnId of ['', 'abc1234567', 'https://evil.example/x', '//evil.example/x', '\\abc123456']) {
      expect(failedPosterFor(notAnId), `${JSON.stringify(notAnId)} must build nothing`).toBe('')
    }
    // The still belongs to the failed state and to no other: a tile that is merely loading does not
    // get painted over with a poster, and a tile that failed gets the still for its OWN clip id.
    expect(playerSource).toContain("const poster = failed ? failedPosterFor(reelId) : ''")
  })

  it('the failure enters only through the platform error report, and the wait is armed on the active tile alone', () => {
    expect(playerSource).toContain('onError: () => setFailed(true)')
    expect(playerSource).toContain('if (!failed || !active) return')
    expect(playerSource).toContain('return scheduleFailedSkip(')
    // A clip already known dead gets no second player: the still stands in, the platform is not re-asked.
    expect(playerSource).toContain('if (failed) return')
  })

  it('no Arabic is typed into either component file: the catalog is the only copy of the AR halves', () => {
    for (const [name, text] of [
      ['src/components/ReelPlayer.tsx', playerSource],
      ['src/pages/FeedPage.tsx', pageSource],
    ] as const) {
      expect(/[\u0600-\u06FF]/.test(text), `${name} carries a typed Arabic literal`).toBe(false)
    }
    // Non-vacuity: the rule above is a rule about Arabic, so the byte class must actually catch it.
    expect(MESSAGES.offline.ar).toMatch(/[\u0600-\u06FF]/)
    expect(MESSAGES.retry.ar).toMatch(/[\u0600-\u06FF]/)
  })
})
