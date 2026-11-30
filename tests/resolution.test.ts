import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { frameSizeFor } from '../src/components/ReelPlayer'
import { DEFAULT_SETTINGS, RESOLUTIONS } from '../src/lib/cap/settingsStore'

const player = readFileSync('src/components/ReelPlayer.tsx', 'utf8')
const settingsPage = readFileSync('src/pages/SettingsPage.tsx', 'utf8')

describe('resolution', () => {
  it('default is 360p', () => {
    expect(DEFAULT_SETTINGS.resolution).toBe('360')
    expect(RESOLUTIONS).toContain('360')
  })

  it('frame size: scaled to the chosen height, same aspect, or null when no scaling applies', () => {
    const f = frameSizeFor('360', 400, 800)
    expect(f).toEqual({ width: 180, height: 360, scale: 800 / 360 })
    expect(frameSizeFor('auto', 400, 800)).toBeNull()
    expect(frameSizeFor('1080', 400, 800)).toBeNull()
    expect(frameSizeFor('360', 0, 0)).toBeNull()
  })

  it('the player makes best-effort quality calls from the setting', () => {
    expect(player).toContain('setPlaybackQualityRange?.')
    expect(player).toContain('vq: QUALITY_NAMES[settings.resolution]')
  })

  it('the app no longer touches captions: YouTube’s own CC button owns them', () => {
    expect(player).not.toContain('cc_load_policy')
    expect(player).not.toContain('cc_lang_pref')
    expect(player).not.toContain('applyCaptions')
    expect(settingsPage).not.toContain("t('captions'")
    expect(settingsPage).not.toContain('updateSettings({ captions')
    expect(settingsPage).not.toContain('settings.captions')
  })

  it('the settings screen writes the choice through the store', () => {
    expect(settingsPage).toContain('updateSettings({ resolution: event.target.value as Resolution })')
  })
})
