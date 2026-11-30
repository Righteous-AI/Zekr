import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { CONTROLS_HIDE_MS, formatTime } from '../src/components/ReelPlayer'

const player = readFileSync('src/components/ReelPlayer.tsx', 'utf8')

describe('reel overlay controls', () => {
  it('hide after about three seconds', () => {
    expect(CONTROLS_HIDE_MS).toBe(3000)
  })

  it('formats time as m:ss and survives junk', () => {
    expect(formatTime(0)).toBe('0:00')
    expect(formatTime(26.9)).toBe('0:26')
    expect(formatTime(125)).toBe('2:05')
    expect(formatTime(NaN)).toBe('0:00')
    expect(formatTime(-4)).toBe('0:00')
  })

  it('are hidden by default and shown by a tap on the gesture layer, which still has pan-y', () => {
    expect(player).toContain('useState(false)')
    expect(player).toContain('const [controlsVisible, setControlsVisible] = useState(false)')
    expect(player).toContain('onClick={() => setControlsVisible((visible) => !visible)}')
    expect(player).toContain("style={{ touchAction: 'pan-y' }}")
  })

  it('do not hide while dragging, restart on interaction, and touches on them do not reach the page', () => {
    expect(player).toContain('if (controlsVisible && !scrubbing) armHide()')
    expect(player).toContain('armHide()')
    expect(player).toContain('onTouchStart={(event) => event.stopPropagation()}')
    expect(player).toContain('player.seekTo(scrubRef.current, true)')
  })

  it("YouTube's own controls stay off", () => {
    expect(readFileSync('src/lib/embeds/hosts.ts', 'utf8')).toContain("controls: '0'")
  })
})
