import { Routes, Route } from 'react-router-dom'
import NavBar from './components/NavBar'
import Footer from './components/Footer'
import BottomNav from './components/BottomNav'
import Toast from './components/Toast'
import LandingPage from './pages/LandingPage'
import PoolListPage from './pages/PoolListPage'
import PoolDetailPage from './pages/PoolDetailPage'
import ResultsPage from './pages/ResultsPage'
import LeaderboardPage from './pages/LeaderboardPage'
import FRSProfilePage from './pages/FRSProfilePage'
import { ToastProvider } from './components/Toast'

export default function App() {
  return (
    <ToastProvider>
      <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
        <NavBar />
        <main style={{ flex: 1 }}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/pools" element={<PoolListPage />} />
            <Route path="/pools/:id" element={<PoolDetailPage />} />
            <Route path="/pools/:id/results" element={<ResultsPage />} />
            <Route path="/leaderboard" element={<LeaderboardPage />} />
            <Route path="/frs/:address" element={<FRSProfilePage />} />
            <Route path="/frs" element={<FRSProfilePage />} />
          </Routes>
        </main>
        <Footer />
        <BottomNav />
      </div>
    </ToastProvider>
  )
}
