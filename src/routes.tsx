import { createHashRouter } from 'react-router-dom'
import FeedPage from './pages/FeedPage'
import SettingsPage from './pages/SettingsPage'

/**
 * The route tree, and the only place a path is decided.
 *
 * `createHashRouter` stays (B11's law: a Capacitor WebView has no server to answer deep paths), and
 * `/settings` is a real route rather than a state flag: B41's screen is reachable by hash
 * (`#/settings`) from the moment it exists, which is how QA drives it until B42 adds the feed's
 * entry button — that button is feed chrome and belongs to that card, not here.
 */
export const routes = createHashRouter([
  {
    path: '/',
    element: <FeedPage />,
  },
  {
    path: '/settings',
    element: <SettingsPage />,
  },
])
