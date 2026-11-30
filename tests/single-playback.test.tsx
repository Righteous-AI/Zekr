/**
 * B58 — at most ONE clip is sounding, and the one that sounds is the one the reader is looking at.
 *
 * Three groups of legs live in this file, and each one is the only witness of its kind:
 *
 *  1. the DECISION, fired as the pure function it is. The graded truth of this card is a table --
 *     `(index, current, leaving, settled)` -> play | hold | stop -- and a table is best read with no
 *     mount in the way. The priority order is the part that cannot be inferred from prose: a tile the
 *     reader has STARTED leaving is released even while it is still the cursor tile and still settled,
 *     because the disease this card exists to kill (b5: mounted players grew) lives in the half-second
 *     of a fling, not at rest.
 *  2. the CARRIERS, read out of the two files' bytes. The decision being correct proves nothing about
 *     whether the page WIREs it: the settle answer must come from the decoder's one offset read, the
 *     leaving fact must be written at the START of the swipe, and the answer must reach the one player
 *     element. Those are byte legs, because byte is where a wire either is or is not.
 *  3. the RENDERED tile, through `renderToStaticMarkup` -- the lane's only legal rendered method (no
 *     DOM environment is installed here; D-14/B31 owns that door). Effects never run under it, which
 *     is exactly what makes it safe for a player component: no platform object is ever asked for. What
 *     it can see is the SHAPE a tile paints -- one box, and one image only when the clip failed -- and
 *     what it cannot see is named at the bottom of this file rather than left implied.
 *
 *  4. the READY DOOR (B60), read out of the player's own bytes: the platform's report that a clip may
 *     start is the SECOND door that can sound a tile, and the law it obeys is an order -- ask the word,
 *     then sound. A neighbour inside the mount window is built early, so this is the door that used to
 *     answer for itself.
 *
 * Named UNVERIFIED at this seat, and by construction: whether a real platform iframe holds exactly one
 * playing stream, whether the taller box fills on glass without bars or crop, and whether a released
 * tile's clip really dies -- all three are E12's screenshot and log-census legs, not legs of this file.
 */

import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import ReelPlayer, {
  playbackPermissionFor,
  type PlaybackPermission,
} from '../src/components/ReelPlayer'
import { isPlayerMounted } from '../src/pages/FeedPage'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const playerSource = read('../src/components/ReelPlayer.tsx')
const pageSource = read('../src/pages/FeedPage.tsx')
const playerLines = playerSource.split('\n')
const pageLines = pageSource.split('\n')

/** The window the mount law pins (B50, held byte-exact by this card): the set the quota rides on. */
const WINDOW = 2

/** The three answers, so no test below has to retype a literal and hope it matches. */
const WORDS: PlaybackPermission[] = ['play', 'hold', 'stop']

/** The lines between the first line whose trim equals `openTrim` and the next whose trim equals `closeTrim`. */
function between(lines: string[], openTrim: string, closeTrim: string) {
  const from = lines.findIndex((line) => line.trim() === openTrim)
  expect(from, `the opener '${openTrim}' was found`).toBeGreaterThan(-1)
  const body = lines.slice(from + 1)
  const offset = body.findIndex((line) => line.trim() === closeTrim)
  expect(offset, `the closer '${closeTrim}' was found after line ${from}`).toBeGreaterThan(-1)
  const kept = body.slice(0, offset + 1)
  return { text: [lines[from], ...kept].join('\n'), lines: kept, from }
}

/** The permission effect, anchored on the one line that writes the ref. */
const permissionEffect = () => between(playerLines, 'permissionRef.current = permission', '}, [active, permission])')

/** The effect that owns the platform object, anchored on its own first guard. */
const lifetimeEffect = () =>
  between(playerLines, 'if (failed) return', '}, [active, failed, permission, preloadNext, reelId, setFailed])')

/**
 * The ready door: the platform's own report that THIS tile's clip can start. B60's law lives in the
 * order of this one handler, and nowhere else in this file's bytes names it, so it is read here.
 */
const readyDoor = () => between(playerLines, 'onReady: () => {', '},')

/** The ruled ask, spelled once here: a drift in the door is a named failure, never a silence. */
const READY_ASK = "if (permissionRef.current !== 'play') return"

/** What the page hands one tile, for every tile of a queue of `length` at a cursor. */
function wordsFor(length: number, current: number, leaving: number | null, settled: boolean) {
  return Array.from({ length }, (_, index) =>
    playbackPermissionFor(index, current, leaving, settled),
  )
}

describe('the decision: one tile sounds, and nobody else does', () => {
  it('the cursor tile plays once the snap has settled on it', () => {
    expect(playbackPermissionFor(7, 7, null, true), 'settled cursor').toBe('play')
    // The cursor is the ONLY tile that ever gets the word. Both neighbours, both directions, and the
    // far tiles of a long tail: all hold. This is the whole "at most one" law in one table.
    const settledCursor = wordsFor(40, 7, null, true)
    expect(settledCursor.filter((word) => word === 'play'), 'exactly one tile sounds').toHaveLength(1)
    expect(settledCursor[7], 'and it is the cursor').toBe('play')
    expect(
      settledCursor.filter((word) => word === 'stop'),
      'nothing is released while the reader is at rest on a tile',
    ).toHaveLength(0)
    for (const index of [5, 6, 8, 9, 0, 39]) {
      expect(settledCursor[index], `tile ${index} holds: built, silent, ready`).toBe('hold')
    }
  })

  it('the cursor tile holds while the snap is still moving, so nothing sounds mid-fling', () => {
    const moving = wordsFor(40, 7, null, false)
    expect(moving[7], 'the tile under the reader is not sounded until the snap settles').toBe('hold')
    expect(
      moving.filter((word) => word === 'play'),
      'an unsettled box has NO playing tile at all -- that is the settle gate, not an oversight',
    ).toHaveLength(0)
  })

  it('a tile the reader started leaving is released while it is still the cursor and still settled', () => {
    // The priority, which is the reason the decision takes FOUR inputs. At the START of a swipe the
    // page has moved nothing yet: the cursor is still the old tile and the last settle answer is still
    // true, so a decision that asked the cursor first would say 'play' to the clip being left and the
    // b5 disease (two clips alive through the fling) would be back with a green table.
    expect(playbackPermissionFor(7, 7, 7, true), 'leaving beats settled').toBe('stop')
    expect(playbackPermissionFor(7, 7, 7, false), 'leaving beats unsettled').toBe('stop')
    expect(playbackPermissionFor(7, 8, 7, true), 'the tile left behind, cursor already moved').toBe('stop')

    const fling = wordsFor(40, 7, 7, true)
    expect(fling[7], 'the tile being left is the only release').toBe('stop')
    expect(
      fling.filter((word) => word === 'play'),
      'and NOTHING sounds for the whole of the fling',
    ).toHaveLength(0)
    expect(fling.filter((word) => word === 'stop'), 'one release, not two').toHaveLength(1)
  })

  it('the word depends on position alone: the same four numbers always answer the same way', () => {
    // Total enumeration over a small board. Two properties are checked on every combination: the answer
    // is always one of the three words, and never more than ONE tile in a queue is told to sound.
    for (let current = 0; current < 6; current++) {
      for (let leaving = -1; leaving < 6; leaving++) {
        for (const settled of [true, false]) {
          const words = wordsFor(6, current, leaving === -1 ? null : leaving, settled)
          for (const word of words) {
            expect(WORDS, `a legal word for current ${current}`).toContain(word)
          }
          expect(
            words.filter((w) => w === 'play').length,
            `at most one playing tile (current ${current}, leaving ${leaving}, settled ${settled})`,
          ).toBeLessThanOrEqual(1)
          expect(
            words.filter((w) => w === 'stop').length,
            `at most one released tile (current ${current}, leaving ${leaving}, settled ${settled})`,
          ).toBeLessThanOrEqual(1)
        }
      }
    }
  })

  it('across the whole mount window at every cursor, at most one alive player is playing', () => {
    // The quota law (B50's WINDOW, untouched by this card) with the PLAYING-set law ON TOP of it: this
    // counts the tiles that are BOTH mounted and sounded, at every cursor of a long tail, at rest and
    // mid-fling. Widening the window or gating the word on the wrong number both land here.
    const length = 120
    for (const current of [0, 1, 2, 40, 117, 119]) {
      for (const leaving of [null, current, Math.max(current - 1, 0)]) {
        for (const settled of [true, false]) {
          const alive: number[] = []
          const sounding: number[] = []
          for (let index = 0; index < length; index++) {
            if (!isPlayerMounted(current, index)) continue
            alive.push(index)
            if (playbackPermissionFor(index, current, leaving, settled) === 'play') sounding.push(index)
          }
          expect(alive.length, 'the mounted set stays bounded by the window').toBeLessThanOrEqual(
            2 * WINDOW + 1,
          )
          expect(sounding.length, `at most one SOUNDING player at cursor ${current}`).toBeLessThanOrEqual(1)
        }
      }
    }

    // And the count is exactly zero for every cursor while the box is unsettled: mid-fling the page
    // holds five live players and sounds none.
    for (const current of [0, 30, 119]) {
      const sounding = Array.from({ length }, (_, index) =>
        isPlayerMounted(current, index) && playbackPermissionFor(index, current, null, false) === 'play'
          ? index
          : -1,
      ).filter((index) => index >= 0)
      expect(sounding, `no live tile sounds at cursor ${current} while the snap is moving`).toHaveLength(0)
    }
  })
})

describe('the page wires the decision it is graded for', () => {
  it('the settle answer is derived from the decoder ONE offset read, not a second one', () => {
    // B57's witness censuses `scrollTop` at exactly 1 and says out loud that the ban "cannot be met by
    // deleting the reader". So the settle law must ride the SAME read: three occurrences of the local
    // (declaration, the index, the settle equality) and one read of the box.
    expect(pageSource.match(/scrollTop/g) ?? [], 'one read of the offset').toHaveLength(1)
    expect(pageSource.match(/offsetPx/g) ?? [], 'declared once, consumed twice').toHaveLength(3)
    expect(
      pageLines.filter((line) => line.trim() === 'const offsetPx = scroller.scrollTop'),
      'the single read, byte-exact',
    ).toHaveLength(1)
    const decoder = between(pageLines, 'const offsetPx = scroller.scrollTop', 'growIfNeeded(index)')
    expect(
      decoder.lines.filter((line) => line.trim() === 'const snapped = Math.abs(offsetPx - index * step) < 1'),
      'the settle answer is an offset equality against the same step, inside the decoder',
    ).toHaveLength(1)
    expect(decoder.text, 'the settle answer is stored from that equality').toContain('setSettled(snapped)')
    expect(decoder.text, 'and the tile being left is recorded when the cursor moves').toContain(
      'if (index !== activeIndex) setLeavingIndex(activeIndex)',
    )
    expect(decoder.text, 'and cleared once the snap has settled').toContain('if (snapped) setLeavingIndex(null)')
    expect(decoder.text, 'the decoder takes no timer as an input').not.toContain('setTimeout')
  })

  it('both facts are written at the START of the swipe, the settle answer first', () => {
    const start = between(pageLines, 'const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {', '}')
    const settleAt = start.lines.findIndex((line) => line.trim() === 'setSettled(false)')
    const leaveAt = start.lines.findIndex((line) => line.trim() === 'setLeavingIndex(activeIndex)')
    expect(settleAt, 'the swipe start un-settles the box').toBeGreaterThan(-1)
    expect(leaveAt, 'the swipe start names the tile being left').toBeGreaterThan(-1)
    expect(settleAt, 'the settle answer goes first, so no render sees a leaving tile that may still sound').toBeLessThan(leaveAt)

    // The five things a swipe start must NOT do: it is not a pager, not a cursor, not a route, not a
    // mount decision, and it never sounds anything itself.
    for (const banned of ['scroll', 'setActiveIndex', 'navigate', 'isPlayerMounted', 'playVideo']) {
      expect(start.text, `the swipe start holds no '${banned}' byte`).not.toContain(banned)
    }
  })

  it('the word reaches the one player element, from exactly one call site', () => {
    expect(
      pageSource.match(/playbackPermissionFor/g) ?? [],
      'the import and the one call site, and nothing else',
    ).toHaveLength(2)
    expect(pageSource.match(/permission=\{/g) ?? [], 'one prop, one spelling').toHaveLength(1)
    const element = between(pageLines, '<ReelPlayer', '/>')
    expect(
      element.lines.filter(
        (line) =>
          line.trim() === 'permission={playbackPermissionFor(index, activeIndex, leavingIndex, settled)}',
      ),
      'the four facts the word needs, in the pinned order',
    ).toHaveLength(1)
    expect(element.text, 'the word rides the same element the mount window gates').toContain('active={')
    expect(element.text, 'and the preload line is still the one lookahead tile').toContain('preloadNext={')
  })

  it('the page never sounds a clip with its own hands', () => {
    // Sound is the player's job, from the player's own object. A page that reached for a player method
    // would be a second door that can open a clip -- the exact shape the observer gate below closes.
    expect(pageSource.match(/playVideo/g) ?? [], 'zero sound bytes in the page').toHaveLength(0)
    expect(pageSource.match(/pauseVideo/g) ?? [], 'zero silence bytes in the page').toHaveLength(0)
    expect(
      pageLines.filter((line) => line.trim().startsWith('const [settled, setSettled]')),
      'the settle fact is page state, so a re-render cannot lose it',
    ).toHaveLength(1)
    expect(
      pageLines.filter((line) => line.trim() === 'const [leavingIndex, setLeavingIndex] = useState<number | null>(null)'),
      'the leaving fact is nullable state',
    ).toHaveLength(1)
  })
})

describe('the player obeys the word it is handed', () => {
  it('only the play answer may sound the clip', () => {
    const effect = permissionEffect()
    expect(effect.text, 'the effect keeps the word fresh for the browser report').toContain(
      'permissionRef.current = permission',
    )
    const playBranchAt = effect.lines.findIndex((line) => line.trim() === "if (permission === 'play') {")
    expect(playBranchAt, 'one branch, and it is the play answer').toBeGreaterThan(-1)
    const rest = effect.lines.slice(playBranchAt + 1).join('\n')
    expect(rest, 'the sound call sits INSIDE the play branch').toContain('player.playVideo()')
    expect(rest, 'after that branch the word is not play, and the clip is silenced then paused').toContain(
      'player.mute()',
    )
    const silence = rest.slice(rest.indexOf('player.mute()'))
    expect(
      silence.indexOf('player.pauseVideo()'),
      'a held neighbour is muted AND paused -- never merely paused',
    ).toBeGreaterThan(-1)
    expect(silence.indexOf('playVideo'), 'and the silence path reaches for no sound').toBe(-1)
  })

  it('a released tile builds no player, and the word is asked before the mount test', () => {
    const lifetime = lifetimeEffect()
    const stopAt = lifetime.lines.findIndex((line) => line.trim() === "if (permission === 'stop') return")
    const mountAt = lifetime.lines.findIndex((line) => line.trim() === 'if (!active && !preloadNext) return')
    expect(stopAt, 'the stop answer returns out of the effect that owns the player').toBeGreaterThan(-1)
    expect(mountAt, 'the build test is still there').toBeGreaterThan(-1)
    expect(stopAt, 'the word is asked FIRST, so the existing teardown is the release door').toBeLessThan(mountAt)
    expect(lifetime.text, 'the release reuses the teardown that already exists').toContain('player.destroy()')
    expect(
      lifetime.lines.filter((line) => line.trim() === 'if (permission === \'stop\') return'),
      'one release guard, not two',
    ).toHaveLength(1)
  })

  it('the browser visibility report asks the word before it asks the ratio', () => {
    const observer = between(
      playerLines,
      'const observer = new IntersectionObserver(',
      'observer.observe(box)',
    )
    const wordAt = observer.lines.findIndex((line) => line.trim().includes("permissionRef.current === 'play'"))
    const ratioAt = observer.lines.findIndex((line) => line.trim().includes('entry.intersectionRatio'))
    expect(wordAt, 'a visibility report may not overrule the page').toBeGreaterThan(-1)
    expect(ratioAt, 'the ratio is still asked').toBeGreaterThan(-1)
    expect(wordAt, 'the word comes first: order is the whole law here').toBeLessThan(ratioAt)
    expect(observer.text, 'and the report never mutes or pauses on its own account while holding').toContain(
      'player.pauseVideo()',
    )
  })

  it('the ready door asks the word before anything inside it sounds', () => {
    // The second door that can sound a clip: the platform says "this tile is ready", and a neighbour
    // built early by the mount window would answer that report by itself. Order is the whole law.
    const door = readyDoor()
    const askAt = door.lines.findIndex((line) => line.trim() === READY_ASK)
    expect(
      door.lines.filter((line) => line.trim() === READY_ASK),
      'the ready door asks the word, exactly once',
    ).toHaveLength(1)
    const sounds = door.lines
      .map((line, offset) => ({ line, offset }))
      .filter(({ line }) => line.trim() === 'player.playVideo()')
    expect(sounds, 'the door keeps its three sound calls').toHaveLength(3)
    expect(
      sounds.filter(({ offset }) => offset < askAt),
      'no sound call stands above the ask: the word is asked FIRST',
    ).toHaveLength(0)
    const clocks = door.lines
      .map((line, offset) => ({ line, offset }))
      .filter(({ line }) => line.trim().startsWith('graceTimer = window.setTimeout'))
    expect(clocks, 'the grace clock keeps its single arm in this door').toHaveLength(1)
    expect(
      clocks.filter(({ offset }) => offset < askAt),
      'and no retry clock runs for a tile nobody released',
    ).toHaveLength(0)
    expect(
      door.lines.slice(0, askAt).join('\n'),
      'above the ask stand guards only: no sound, no silence, no clock',
    ).not.toMatch(/playVideo|pauseVideo|player[.]mute[()]|setTimeout/)
    expect(
      door.lines.filter((line) => line.includes('/*') || line.includes('*/')),
      'no block comment inside the door: a pinned line that is inert is not a law',
    ).toHaveLength(0)
  })

  it('a neighbour held at ready answers to the LIVE word, and the door commands nothing of the page', () => {
    const door = readyDoor()
    expect(
      door.lines.filter((line) => line.trim() === READY_ASK),
      'the door reads the ref the effect mirrors, not a word captured when the player was built',
    ).toHaveLength(1)
    expect(
      door.lines.filter((line) => /permission\s*===/.test(line)),
      'the door compares no captured word of its own: a stale copy is not the word',
    ).toHaveLength(0)
    expect(door.text, 'the ready door moves no reader and grows no queue').not.toMatch(
      /setActiveIndex|scrollTo|growIfNeeded|advancePast/,
    )
    expect(door.lines.filter((line) => line.trim() === 'player.mute()'), 'the door mutes twice').toHaveLength(2)
    expect(
      permissionEffect().text,
      'the effect that mirrors the word stays the only starter once the word flips',
    ).toContain('permissionRef.current = permission')
  })

  it('the word is one type, one function, and one prop -- no second opinion', () => {
    expect(playerSource.match(/export type PlaybackPermission/g) ?? [], 'one type').toHaveLength(1)
    expect(playerSource.match(/playbackPermissionFor/g) ?? [], 'the definition only; the page calls it').toHaveLength(1)
    expect(playerSource.match(/PlaybackPermission/g) ?? [], 'type, return, prop').toHaveLength(3)
    expect(playerSource.match(/new YT[.]Player\(/g) ?? [], 'one instantiation site').toHaveLength(1)
    expect(
      playerLines.filter((line) => line.trim() === 'const permissionRef = useRef(permission)'),
      'the word is kept in a ref, not re-read from a closure',
    ).toHaveLength(1)
    expect(
      playerSource.match(/permissionRef[.]current/g) ?? [],
      'the mirror write, the visibility door, the ready door: the word is in hand at both doors that can sound a clip',
    ).toHaveLength(3)
    expect(WORDS.every((word) => playerSource.includes(`'${word}'`)), 'all three words are real').toBe(true)
    expect(playerSource.match(/'play'/g) ?? [], 'the type, the answer, the branch, the report, the ready door').toHaveLength(5)
    expect(playerSource.match(/'hold'/g) ?? [], 'the type, the fallthrough, the settle gate').toHaveLength(3)
    expect(playerSource.match(/'stop'/g) ?? [], 'the type, the answer, the guard').toHaveLength(3)
  })
})

describe('the rendered tile: one box, and one image only when the clip failed', () => {
  /**
   * The tile, painted. `renderToStaticMarkup` runs no effects, so no platform object and no script is
   * ever asked for -- which is the only reason a player component can be rendered in a node test.
   */
  const paint = (permission: PlaybackPermission, active = true, preloadNext = false) =>
    renderToStaticMarkup(
      createElement(ReelPlayer, { reelId: 'dQw4w9WgXcQ', active, permission, preloadNext, onSkip: () => {} }),
    )

  it('a tile paints exactly one observed box, at full height', () => {
    for (const permission of WORDS) {
      const html = paint(permission, permission === 'play')
      const boxes = html.match(/class="h-full w-full bg-zinc-900"/g) ?? []
      expect(boxes, `one box per tile, whatever the word is (${permission})`).toHaveLength(1)
      expect(html, `the player's own wrapper is full-height (${permission})`).toContain(
        'class="reel-player relative h-full w-full"',
      )
      expect(html, `no letterbox frame survives on glass-bound markup (${permission})`).not.toContain('aspect-video')
    }
  })

  it('a tile that has not failed paints no image at all', () => {
    // §2's "never a second zoomed or cropped copy", measured: the normal tile is the platform's box and
    // nothing else. A decorative poster here would be a second copy of the same clip.
    for (const permission of WORDS) {
      const html = paint(permission, permission === 'play')
      expect(html.match(/<img/g) ?? [], `no image in a healthy tile (${permission})`).toHaveLength(0)
      expect(html, `no unmute control is offered before the platform refuses (${permission})`).not.toContain(
        '<button',
      )
    }
  })

  it('the only image the player may paint is the failed clip still, behind one branch', () => {
    // The failed state is page-internal (the platform's error report sets it) and no effect runs under
    // this renderer, so the state cannot be seeded here -- named below rather than faked. What CAN be
    // graded is the shape: one image element in the file, and it stands inside the failure branch.
    const imgs = playerLines.filter((line) => line.trim().startsWith('<img'))
    expect(imgs, 'one image element in the player').toHaveLength(1)
    const failedBranch = between(playerLines, '{failed &&', '))}')
    expect(failedBranch.text, 'the image belongs to the failed branch').toContain('<img')
    expect(failedBranch.text, 'and a failed tile with no still paints a plain box, not a broken image').toContain(
      "<div aria-hidden=\"true\"",
    )
    expect(
      playerLines.filter((line) => line.includes('onError: () => setFailed(true)')),
      'the failure is the platform report, the only door that opens the still',
    ).toHaveLength(1)
  })

  it('the word never changes what a tile looks like', () => {
    // Playback permission is behaviour, not chrome: a reader must not be able to see which tile the
    // page thinks is sounding. Three words, byte-identical markup.
    const marks = WORDS.map((permission) => paint(permission, permission === 'play'))
    expect(marks[1], 'hold paints the same tile as play').toBe(marks[0])
    expect(marks[2], 'stop paints the same tile as play').toBe(marks[0])
  })
})

/**
 * UNVERIFIED at this seat, named rather than implied:
 *  - the failed-still state is NOT rendered above (it is set by a platform error report inside an
 *    effect, and this renderer runs none), so the still is graded by SHAPE -- one image, one branch,
 *    one door -- not by a painted pixel;
 *  - no platform object is ever constructed here, so `pauseVideo`, `mute` and `destroy` are graded as
 *    CALL SITES and orders, never as effects on a real clip; whether a destroyed player really frees
 *    its stream, and whether the whole app holds one playing stream on glass, is E12's log census;
 *  - the taller box is graded as markup and as a shipped-CSS absence (`aspect-ratio` gone); that it
 *    FILLS a real viewport with no bars and no crop is E12's screenshot;
 *  - the settle answer is graded as a byte-derived equality plus a pure table. Whether a real fling
 *    emits a final `onScroll` with an offset within 1 px of the tile boundary -- the physical half of
 *    "settled" -- is not a leg of this file, and no leg of this instrument;
 *  - the ready door is graded as ORDER and CENSUS over its bytes. What it cannot grade from node is
 *    whether the platform really leaves a never-started clip paused at ready, and whether the arriving
 *    tile sounds the moment the word flips -- that is E12's playing-stream census on glass.
 */
