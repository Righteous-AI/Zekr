/**
 * E5 — the header's source badge renders in JSX position, and this file is the leg that sees it.
 *
 * cl-zekr's E4 device audit read `10763 · [object Object]` in every observed state
 * (`auditor/VERDICT.md`, `result: FAIL`). The bytes were a string template in `src/pages/FeedPage.tsx`
 * interpolating a React element, and an element's `toString()` is exactly that text. The pen reproduced
 * the device's own string in a scratch twin with this same renderer and no DOM library, which is the
 * whole reason this file exists in the gate the lane already runs rather than in a unbuilt DOM suite.
 *
 * POSITION here, never catalog content: the Arabic halves of these three strings belong to
 * `tests/i18n-catalog-golden.test.ts:37-42`, and the English halves below are written as the ASCII
 * literals of `src/i18n/messages.ts:19-21` only so the rendered markup has something to be found in.
 * B34 owns the bytes; this file owns where they render. Naming the split keeps B34's tautology law
 * intact and keeps this file from becoming a second catalog to keep in sync.
 *
 * vitest's default `node` environment, `renderToStaticMarkup` from `react-dom/server` — imported as
 * `tests/feed-page.test.tsx:21` imports it. No new dependency, no `vitest.config.*`, no
 * `test.environment` line, nothing from D-14/B31. What the server renderer cannot see — effects,
 * `window.location`, live `textContent` — stays D-14/B31's ground and is claimed nowhere here.
 */

import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import { SourceLine } from '../src/pages/FeedPage'
import type { MessageKey } from '../src/i18n/messages'

/** The count the device actually showed, so the markup below is the observed shape, not a tidy one. */
const COUNT = 10763

/** One render per leg: the badge exactly as the header renders it, with nothing wrapped around it. */
function badge(sourceKey: MessageKey | null): string {
  return renderToStaticMarkup(<SourceLine count={COUNT} sourceKey={sourceKey} />)
}

describe('header source badge renders as JSX children (E5)', () => {
  it('live: count, separator and label all render, and no [object Object] anywhere', () => {
    const html = badge('live')
    expect(html).not.toContain('[object Object]')
    expect(html).toContain('10763')
    expect(html).toContain('live')
    expect(html).toContain('dir="rtl"')
  })

  it('cache: the saved-copy label renders as a child, not as a stringified element', () => {
    const html = badge('cache')
    expect(html).not.toContain('[object Object]')
    expect(html).toContain('10763')
    expect(html).toContain('saved copy')
    expect(html).toContain('dir="rtl"')
  })

  it('sample: the bundled-sample label renders as a child, not as a stringified element', () => {
    const html = badge('sample')
    expect(html).not.toContain('[object Object]')
    expect(html).toContain('10763')
    expect(html).toContain('bundled sample')
    expect(html).toContain('dir="rtl"')
  })

  it('null sourceKey: the count still renders, and no undefined or null text leaks into the badge', () => {
    const html = badge(null)
    expect(html).toContain('10763')
    expect(html).not.toContain('undefined')
    expect(html).not.toContain('null')
  })
})
