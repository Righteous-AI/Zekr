// Capability seam for the Android back button (platform-facing, so it lives in `cap/`).
//
// The native shell (MainActivity) asks the page `window.__zekrBack()` on every back press. A true
// answer means the page handled it and the app stays open; anything else lets the platform's own
// back behaviour run (history step, then leaving the app from the reel screen).
//
// On the settings screen, back returns to the reels screen. Settings are written to the store the
// moment a control changes, so there is nothing left to save at that point: the reels screen rebuilds
// its queue from the store when it mounts.

interface BackRouter {
  state: { location: { pathname: string } }
  navigate: (to: string, options?: { replace?: boolean }) => unknown
}

interface WindowWithBack extends Window {
  __zekrBack?: () => boolean
}

/** The decision, pure so it can be graded without a window. */
export function handleBack(router: BackRouter): boolean {
  if (router.state.location.pathname !== '/settings') return false
  void router.navigate('/', { replace: true })
  return true
}

/** Installs the hook the native shell calls. Returns the uninstall function. */
export function installBackHandler(router: BackRouter): () => void {
  const w = window as WindowWithBack
  w.__zekrBack = () => handleBack(router)
  return () => {
    delete w.__zekrBack
  }
}
