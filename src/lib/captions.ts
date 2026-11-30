/**
 * Caption control for the embedded YouTube player.
 *
 * What YouTube's embed does: cc_load_policy=1 forces caption tracks on, but cc_load_policy=0 only
 * means "use the viewer's own preference", so it does NOT force them off. The captions module is
 * loaded lazily and may not exist yet when onReady fires. So the choice is applied again on every
 * moment the module can appear: ready, onApiChange, and each time the clip reaches PLAYING.
 *
 * Limits that no player setting can change: captions burned into the picture, and clips with no
 * caption track (turning "on" then does nothing).
 *
 * Every call is optional and wrapped. The module methods below are undocumented.
 */
export interface CaptionTrack {
  languageCode?: string
  kind?: string
}

export interface CaptionPlayer {
  loadModule?: (name: string) => void
  unloadModule?: (name: string) => void
  getOptions?: (module?: string) => unknown
  getOption?: (module: string, option: string) => unknown
  setOption?: (module: string, option: string, value: unknown) => void
}

/** Pick the track for the app language, else the first available (manual tracks before auto). */
export function pickTrack(tracks: CaptionTrack[], lang: 'ar' | 'en'): CaptionTrack | null {
  if (tracks.length === 0) return null
  const base = (t: CaptionTrack) => (t.languageCode ?? '').toLowerCase().split(/[-_]/)[0]
  const manual = tracks.filter((t) => t.kind !== 'asr')
  const pool = manual.length > 0 ? manual : tracks
  return (
    pool.find((t) => base(t) === lang) ??
    tracks.find((t) => base(t) === lang) ??
    pool[0] ??
    null
  )
}

/** Returns true when the wanted state could be applied (so callers can stop retrying). */
export function applyCaptions(player: CaptionPlayer, on: boolean, lang: 'ar' | 'en'): boolean {
  try {
    if (!on) {
      try {
        player.setOption?.('captions', 'track', {})
      } catch {
        // ignored
      }
      player.unloadModule?.('captions')
      player.unloadModule?.('cc')
      return true
    }
    player.loadModule?.('captions')
    const raw = player.getOption?.('captions', 'tracklist')
    const tracks = Array.isArray(raw) ? (raw as CaptionTrack[]) : []
    const track = pickTrack(tracks, lang)
    if (track === null || track.languageCode === undefined) return false
    player.setOption?.('captions', 'track', { languageCode: track.languageCode })
    return true
  } catch {
    return false
  }
}
