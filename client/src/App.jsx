import { RealtimeProvider } from '@neon/realtime-react'
import HomePage from './pages/HomePage.jsx'
import { realtimeClient } from './services/realtime.js'

export default function App() {
  if (!realtimeClient) return <HomePage />
  return (
    <RealtimeProvider client={realtimeClient}>
      <HomePage />
    </RealtimeProvider>
  )
}
