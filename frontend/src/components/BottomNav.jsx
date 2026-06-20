import { NavLink } from 'react-router-dom'

const items = [
  { to: '/pools', label: 'Pools', icon: PoolsIcon },
  { to: '/leaderboard', label: 'Rankings', icon: LeaderboardIcon },
  { to: '/frs', label: 'My FRS', icon: FRSIcon },
  { to: '#', label: 'Alerts', icon: AlertIcon },
  { to: '#', label: 'Wallet', icon: WalletIcon },
]

export default function BottomNav() {
  return (
    <>
      <nav style={{
        position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: 100,
        height: 60, background: 'var(--ash)',
        borderTop: '1px solid var(--border-dark)',
        display: 'flex', justifyContent: 'space-around', alignItems: 'center',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }} className="bottom-nav">
        {items.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={label} to={to}
            style={({ isActive }) => ({
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
              color: isActive ? 'var(--turbo-orange)' : 'var(--stone-grey)',
              fontFamily: 'var(--font-mono)', fontSize: 9, letterSpacing: '0.08em',
              textTransform: 'uppercase', padding: '4px 12px',
              transition: 'color 0.15s',
              borderTop: isActive ? '2px solid var(--turbo-orange)' : '2px solid transparent',
            })}
          >
            <Icon />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
      <style>{`
        .bottom-nav { display: none !important; }
        @media (max-width: 768px) { .bottom-nav { display: flex !important; } }
      `}</style>
    </>
  )
}

function PoolsIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
      <rect x="3" y="14" width="7" height="7" /><rect x="14" y="14" width="7" height="7" />
    </svg>
  )
}
function LeaderboardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M18 20V10M12 20V4M6 20v-6" />
    </svg>
  )
}
function FRSIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 12l5-5 4 4 5-6 4 4" /><path d="M21 12v6a1 1 0 01-1 1H4a1 1 0 01-1-1v-6" />
    </svg>
  )
}
function AlertIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.73 21a2 2 0 01-3.46 0" />
    </svg>
  )
}
function WalletIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2z" />
      <circle cx="17" cy="14" r="1" fill="currentColor" />
      <path d="M6 7V5a2 2 0 012-2h8a2 2 0 012 2v2" />
    </svg>
  )
}
