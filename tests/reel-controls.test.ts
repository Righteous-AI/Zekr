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

  it('the middle of the tile is open to the player; four edge strips keep the swipe gestures', () => {
    expect(player).not.toContain('reel-gesture-layer absolute inset-0')
    for (const side of ['top', 'bottom', 'left', 'right']) expect(player).toContain(`reel-gesture-${side}`)
    expect(player.match(/touchAction: 'pan-y'/g)?.length).toBe(4)
  })

  it("YouTube's own controls param stays as before", () => {
    expect(readFileSync('src/lib/embeds/hosts.ts', 'utf8')).toContain("controls: '0'")
  })
})
