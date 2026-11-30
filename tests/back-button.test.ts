import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { handleBack } from '../src/lib/cap/backButton'

const fake = (pathname: string) => {
  const calls: Array<[string, { replace?: boolean } | undefined]> = []
  return { calls, router: { state: { location: { pathname } }, navigate: (to: string, o?: { replace?: boolean }) => void calls.push([to, o]) } }
}

describe('back button', () => {
  it('on settings it returns to the reels screen (replace) and reports handled', () => {
    const { calls, router } = fake('/settings')
    expect(handleBack(router)).toBe(true)
    expect(calls).toEqual([['/', { replace: true }]])
  })

  it('on the reels screen it is not handled, so the platform default runs', () => {
    const { calls, router } = fake('/')
    expect(handleBack(router)).toBe(false)
    expect(calls).toEqual([])
  })

  it('the native shell asks the page first and falls back to the default', () => {
    const java = readFileSync('android/app/src/main/java/cloud/redseafire/zekr/MainActivity.java', 'utf8')
    expect(java).toContain('window.__zekrBack')
    expect(java).toContain('OnBackPressedCallback')
    expect(readFileSync('src/main.tsx', 'utf8')).toContain('installBackHandler(routes)')
  })
})
