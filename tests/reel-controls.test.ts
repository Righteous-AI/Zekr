import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const player = readFileSync('src/components/ReelPlayer.tsx', 'utf8')

describe('native controls (YouTube play/pause is the control)', () => {
  it('our own play/pause, seek bar and time readout are gone', () => {
    expect(player).not.toContain('reel-controls')
    expect(player).not.toContain('aria-label="Seek"')
    expect(player).not.toContain('controlsVisible')
    expect(player).not.toContain('seekTo(')
  })

  it('no cover over the frame', () => {
    expect(player).not.toContain('reel-shield')
  })

  it('the middle of the tile is open to the player; edge strips keep the swipe gestures', () => {
    expect(player).not.toContain('reel-gesture-layer absolute inset-0')
    for (const side of ['top-left', 'top-right', 'left', 'right']) expect(player).toContain(`reel-gesture-${side}`)
    expect(player.match(/touchAction: 'pan-y'/g)?.length).toBe(4)
  })

  it("the top middle is open: YouTube's own sound and CC buttons live there and a strip would eat their taps", () => {
    expect(player).not.toContain('reel-gesture-top absolute inset-x-0')
    expect(player).not.toContain("reel-gesture-top'")
  })

  it("the bottom edge is open: YouTube's own bar lives there and a strip would eat its taps", () => {
    expect(player).not.toContain('reel-gesture-bottom')
  })

  it("YouTube's own controls are on", () => {
    expect(readFileSync('src/lib/embeds/hosts.ts', 'utf8')).toContain("controls: '1'")
  })
})
