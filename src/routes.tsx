import { createHashRouter } from 'react-router-dom'
import FeedPage from './pages/FeedPage'

export const routes = createHashRouter([
  {
    path: '/',
    element: <FeedPage />,
  },
])
