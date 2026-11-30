import { describe, expect, it, vi } from 'vitest'
import { applyCaptions, pickTrack, type CaptionPlayer } from '../src/lib/captions'

function fake(tracks: unknown): CaptionPlayer & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    loadModule: (n) => void calls.push(`load:${n}`),
    unloadModule: (n) => void calls.push(`unload:${n}`),
    getOption: () => tracks,
    setOption: (m, o, v) => void calls.push(`set:${m}:${o}:${JSON.stringify(v)}`),
  }
}

describe('caption control', () => {
  it('off clears the track and unloads the module', () => {
    const p = fake([])
    expect(applyCaptions(p, false, 'ar')).toBe(true)
    expect(p.calls).toContain('set:captions:track:{}')
    expect(p.calls).toContain('unload:captions')
    expect(p.calls.some((c) => c.startsWith('load:'))).toBe(false)
  })
  it('on picks the app language track', () => {
    const p = fake([{ languageCode: 'en' }, { languageCode: 'ar' }])
    expect(applyCaptions(p, true, 'ar')).toBe(true)
    expect(p.calls).toContain('set:captions:track:{"languageCode":"ar"}')
  })
  it('on falls back to the first manual track, then auto', () => {
    expect(pickTrack([{ languageCode: 'fr', kind: 'asr' }, { languageCode: 'de' }], 'en')?.languageCode).toBe('de')
    expect(pickTrack([{ languageCode: 'fr', kind: 'asr' }], 'en')?.languageCode).toBe('fr')
    expect(pickTrack([], 'en')).toBeNull()
  })
  it('on with no track list yet reports not applied so it is retried', () => {
    expect(applyCaptions(fake(undefined), true, 'en')).toBe(false)
  })
  it('never throws when the module methods throw or are missing', () => {
    const boom = vi.fn(() => { throw new Error('x') })
    expect(() => applyCaptions({ loadModule: boom, unloadModule: boom, setOption: boom }, true, 'en')).not.toThrow()
    expect(() => applyCaptions({}, false, 'en')).not.toThrow()
  })
})
