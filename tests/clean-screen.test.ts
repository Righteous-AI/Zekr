// THE CLEAN SCREEN, graded (B55, ORDERS-2026-11-30 §2 — “no buttons at all on this screen”).
//
// This file is the DELETION CENSUS for the clean-up: what left the reader's screen must stay gone,
// and what the order RULED to stay — the offline notice with its one repair, the pull-down gesture,
// one player behind one mount gate — must still be there. Two species, each named where it is used:
//  * a RENDERED census over `renderToStaticMarkup` of the REAL page, the species B51 shipped for the
//    settings entry. This lane installs no DOM environment (D-14/B31 owns that door), effects never
//    run, the ladder never resolves and the queue starts EMPTY: the markup is the shell. So the
//    rendered legs below prove what a reader's screen does NOT contain, and a leg that needs a tile,
//    an overlay or a control in the tree reads the page's own bytes instead and says so in its title.
//    The device truth for what a reader actually sees stays E12's clean-screen screenshot.
//  * an OCCURRENCE census (`occurrences` below — every occurrence, not every line carrying it), the
//    counting NOTE-1's law put into this card's instrument, so a stacked or renamed readout cannot
//    hide inside a line here either.
//
// Nothing here retypes a string: the words are read from the one catalog and compared against the
// markup, per the lane's AR/EN law.

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import FeedPage, { OfflineNotice } from '../src/pages/FeedPage'
import { MESSAGES, type MessageKey } from '../src/i18n/messages'

const pageSource = readFileSync(new URL('../src/pages/FeedPage.tsx', import.meta.url), 'utf8')
const pageLines = pageSource.split('\n')

/**
 * The feed screen as a string: the page itself, at the empty queue it starts on.
 *
 * B56 PIN RETIREMENT (ruled by the card, one of three files): the page navigates now, and the
 * router hook THROWS outside a router -- measured at the freeze, a bare render of this page is an
 * error rather than a render. So the shell renders inside a memory router, which paints NOTHING of
 * its own: the report measures the wrapped shell against the shell this file rendered at B55 and
 * finds the two byte-for-byte the same, which is why every census below keeps its old number.
 */
function screenMarkup(): string {
  return renderToStaticMarkup(createElement(MemoryRouter, null, createElement(FeedPage)))
}

/** Every occurrence of a literal, not every line carrying one (NOTE-1's counting). */
function occurrences(haystack: string, needle: string): number {
  return haystack.split(needle).length - 1
}

/** Both shipped halves of a catalog key, read from the catalog — never retyped here. */
function halves(key: MessageKey): string[] {
  return [MESSAGES[key].en, MESSAGES[key].ar]
}

/** The catalog keys the four deleted readouts spoke with (the badge's pair included). */
const READOUT_KEYS: MessageKey[] = ['loading', 'live', 'cache', 'sample', 'balanced', 'unbalanced']

describe('the clean reel screen (B55)', () => {
  it('the ladder readouts ride ONE flag and the shipped default is FALSE whole-line', () => {
    const defs = pageLines.filter((line) => line.trim().startsWith('const DEBUG_OVERLAY'))
    expect(defs, 'one definition of the flag in the page, and one only').toHaveLength(1)
    expect(defs[0], 'the pinned byte: FALSE, whole-line, no sibling spelling').toBe('const DEBUG_OVERLAY = false;')
    expect(defs[0], 'and it sits at the top level of the module, unindented').toBe(defs[0].trim())
    const assigns = pageSource.match(/DEBUG_OVERLAY\s*=/g) ?? []
    expect(assigns, 'assigned exactly once — no second definition, no reassignment').toHaveLength(1)
    expect(
      occurrences(pageSource, 'DEBUG_OVERLAY'),
      'the definition plus its one gate, and no third opinion about the flag',
    ).toBeGreaterThanOrEqual(2)
    expect(pageSource, 'no truthy variant of the flag anywhere in the page').not.toMatch(/DEBUG_OVERLAY\s*=\s*true/)
    expect(pageSource, 'not a let, not a parameter, not a storage read').not.toMatch(
      /(let|var)\s+DEBUG_OVERLAY|DEBUG_OVERLAY\s*\|\|/,
    )
  })

  it('the screen a reader gets renders none of the four readouts', () => {
    const html = screenMarkup()
    expect(html, 'the shell rendered at all').toContain('<section')
    expect(html, 'no count-then-origin separator on a reader’s screen').not.toContain('·')
    expect(html, 'no header painted over the reel').not.toContain('<header')
    expect(html, 'the trail renders no list').not.toContain('<ul')
    expect(html, 'and none of its rows').not.toContain('<li')
    for (const key of READOUT_KEYS) {
      for (const half of halves(key)) {
        expect(
          html,
          `the ${key} readout (${JSON.stringify(half)}) is not on the reader's screen`,
        ).not.toContain(half)
      }
    }
  })

  it('the four readouts exist behind the gate and nowhere else in the page', () => {
    const gates = pageLines.filter((line) => line.trim() === '{DEBUG_OVERLAY && (')
    expect(gates, 'the readouts ride ONE gate, opened once').toHaveLength(1)
    const gateLine = gates[0]
    const gateAt = pageLines.indexOf(gateLine)
    const indent = gateLine.slice(0, gateLine.length - gateLine.trimStart().length)
    // The gate closes at ITS OWN indentation: a nested `)}` from a readout's own conditional is not
    // the end of the block, and a slice that stopped there would make the census below look clean.
    const closeAt = pageLines.findIndex((line, i) => i > gateAt && line === `${indent})}`)
    expect(closeAt, 'and that gate closes at the indentation it opened at').toBeGreaterThan(gateAt)
    const gated = pageLines.slice(gateAt, closeAt + 1).join('\n')
    expect(gated, 'the slice spans the whole readout block').toContain('</header>')
    const readoutBytes = [
      '<Label k="loading" />',
      '{feed?.count ?? 0}',
      '<Label k={sourceKey} />',
      'usesChannelFirst(feed)',
      'result.trail.map(',
    ]
    for (const token of readoutBytes) {
      expect(occurrences(pageSource, token), `${token} is written once in the page`).toBe(1)
      expect(gated, `${token} sits behind the flag and nowhere else`).toContain(token)
    }
    expect(occurrences(pageSource, '<Label'), 'the page owns exactly three labels').toBe(3)
    expect(occurrences(gated, '<Label'), 'and all three are behind the flag').toBe(3)
  })

  it('the page owns no still, no media element, no anchor and no refresh control', () => {
    for (const token of [
      '<img',
      '<iframe',
      '<video',
      '<a ',
      '<Link',
      '<h2',
      '<select',
      'onClick={refreshFeed}',
      'border-b border-zinc-800 p-3',
    ]) {
      expect(occurrences(pageSource, token), `${token} left the page with the order`).toBe(0)
    }
    // B56 RETIREMENT, said where a reader looks for it: this list carried the router module name,
    // because at B55 the page owned no routing byte at all. ORDERS-2026-11-30 §3 puts one route IN
    // the page, so that entry is retired here -- and the entry ABOVE it, the anchor spelling the
    // deleted entry button left behind, STAYS banned: the page reaches its route through the
    // router's own door and still paints no anchor of its own.
    const html = screenMarkup()
    expect(
      html.match(/<img|<iframe|<video|<a\s|<button/g) ?? [],
      'a reader’s shell holds no media, no anchor and no button at all',
    ).toHaveLength(0)
  })

  it('what the order RULED to stay stays: the offline pair, its one repair, the gesture', () => {
    const notice = renderToStaticMarkup(createElement(OfflineNotice))
    expect(notice, 'the offline pair keeps both halves').toContain(MESSAGES.offline.en)
    expect(notice, 'and neither half is retyped here').toContain(MESSAGES.offline.ar)
    expect(notice, 'the notice grows no control of its own').not.toContain('<button')
    expect(occurrences(pageSource, '<button'), 'exactly one control is left on this screen').toBe(1)
    expect(occurrences(pageSource, '<p'), 'the offline pair plus the empty pair, and no caption').toBe(4)
    expect(pageLines.filter((line) => line.includes('refreshFeed')), 'one handler, one caller, no control').toHaveLength(2)
    expect(pageSource, 'the handler survives').toContain('const refreshFeed = () => {')
    expect(pageSource, 'the gesture survives').toContain('if (isRefreshSwipe(touchStartIndex.current, dy)) refreshFeed()')
    const from = pageSource.indexOf('{offline && (')
    expect(from, 'the offline surface rides the offline flag alone').toBeGreaterThan(-1)
    const overlay = pageSource.slice(from, pageSource.indexOf('</div>', from))
    expect(overlay, 'the notice is in the overlay').toContain('<OfflineNotice />')
    expect(overlay, 'and so is the page’s only repair control').toContain('onClick={retryFeed}')
    expect(occurrences(pageSource, 'onClick={retryFeed}'), 'wired once').toBe(1)
  })

  it('one tile, one player, behind the mount gate, and no captions on the tile', () => {
    const gates = pageLines.filter((line) => line.trim().startsWith('{isPlayerMounted'))
    expect(gates, 'exactly one JSX conditional on the mount decision').toHaveLength(1)
    expect(gates[0].trim(), 'the gate is the decision alone, unadorned').toBe(
      '{isPlayerMounted(activeIndex, index) && (',
    )
    expect(pageLines.filter((line) => line.includes('<ReelPlayer')), 'and one player element').toHaveLength(1)
    expect(occurrences(pageSource, 'isPlayerMounted'), 'signature + that one gate').toBe(2)
    expect(pageSource, 'the tile keeps the snap geometry B57 owns').toContain('h-full snap-start snap-always')
    expect(pageSource, 'a tile carries no captions').not.toMatch(/reel\.(title|channel)/)
    expect(pageSource, 'no Arabic is typed into the page: the catalog owns the AR halves').not.toMatch(
      /[\u0600-\u06FF]/,
    )
  })
})
