/**
 * Regression legs for the on-device bugs reported from the b7 build: video offset to the right and
 * half the screen black (platform frame left at its 640x390 default), status bar still visible,
 * a tap turning the screen black, the unmute button blanking the screen, and platform chrome over
 * the clip. Source-shape legs: the behaviour itself was exercised in a mobile-emulated browser run
 * (see the PR notes), a real phone is still the final check.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { EMBED_PARAMS } from '../src/lib/embeds/hosts'

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8')
const player = read('../src/components/ReelPlayer.tsx')
const html = read('../index.html')
const css = read('../src/index.css')
const config = read('../capacitor.config.ts')
const activity = read('../android/app/src/main/java/cloud/redseafire/zekr/MainActivity.java')

describe('layout: the clip fills the screen exactly', () => {
  it('the platform frame is told to fill its box, not left at its default size', () => {
    expect(player).toContain("width: '100%'")
    expect(player).toContain("height: '100%'")
    expect(player).toContain('[&_iframe]:absolute')
    expect(player).toContain('[&_iframe]:w-full')
    expect(player).toContain('[&_iframe]:h-full')
  })
  it('the page cannot scroll sideways and the viewport covers the cutout', () => {
    expect(css).toMatch(/overflow-x:\s*hidden/)
    expect(html).toContain('viewport-fit=cover')
  })
})

describe('gestures and taps', () => {
  it('a transparent layer above the frame owns touches so the page sees swipes', () => {
    expect(player).toContain('reel-gesture-layer absolute inset-0 z-10')
    expect(player).toContain("touchAction: 'pan-y'")
  })
  it('the unmute button stops its touches and sits above the gesture layer', () => {
    expect(player).toContain('z-20')
    expect(player).toContain('event.stopPropagation()')
  })
})

describe('platform chrome', () => {
  it('controls and the frame extras are off', () => {
    expect(EMBED_PARAMS.controls).toBe('0')
    expect(EMBED_PARAMS).toMatchObject({ fs: '0', disablekb: '1', iv_load_policy: '3' })
  })
})

describe('android bars', () => {
  it('bars are hidden again on resume and on every focus gain, and configured hidden at start', () => {
    expect(activity).toContain('public void onResume()')
    expect(activity).toContain('public void onWindowFocusChanged(boolean hasFocus)')
    expect(config).toMatch(/hidden:\s*true/)
  })
  it('the webview is not padded by bar insets', () => {
    expect(config).toContain("insetsHandling: 'native'")
    expect(config).toContain("initialViewportFitValueHint: 'cover'")
  })
})
