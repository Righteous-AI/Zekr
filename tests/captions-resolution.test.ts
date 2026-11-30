import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { frameSizeFor } from '../src/components/ReelPlayer'
import { DEFAULT_SETTINGS, RESOLUTIONS } from '../src/lib/cap/settingsStore'

const player = readFileSync('src/components/ReelPlayer.tsx', 'utf8')
const settingsPage = readFileSync('src/pages/SettingsPage.tsx', 'utf8')

describe('captions and resolution', () => {
  it('defaults are 360p and captions off', () => {
    expect(DEFAULT_SETTINGS.resolution).toBe('360')
    expect(DEFAULT_SETTINGS.captions).toBe(false)
    expect(RESOLUTIONS).toContain('360')
  })

  it('frame size: scaled to the chosen height, same aspect, or null when no scaling applies', () => {
    const f = frameSizeFor('360', 400, 800)
    expect(f).toEqual({ width: 180, height: 360, scale: 800 / 360 })
    expect(frameSizeFor('auto', 400, 800)).toBeNull()
    expect(frameSizeFor('1080', 400, 800)).toBeNull()
    expect(frameSizeFor('360', 0, 0)).toBeNull()
  })

  it('the player sends cc_load_policy from the setting, and best-effort quality calls', () => {
    expect(player).toContain('cc_load_policy: settings.captions ? 1 : 0')
    expect(player).toContain("loadModule?.('captions')")
    expect(player).toContain("unloadModule?.('captions')")
    expect(player).toContain('setPlaybackQualityRange?.')
    expect(player).toContain('vq: QUALITY_NAMES[settings.resolution]')
  })

  it('the settings screen writes both through the store', () => {
    expect(settingsPage).toContain('updateSettings({ captions: event.target.checked })')
    expect(settingsPage).toContain('updateSettings({ resolution: event.target.value as Resolution })')
  })
})
