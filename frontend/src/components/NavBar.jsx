import { Link, NavLink } from 'react-router-dom'
import { useState } from 'react'
import { useCurrentAccount, useConnectWallet, useWallets, useDisconnectWallet } from '@mysten/dapp-kit'

const navLinks = [
  { to: '/pools', label: 'Pools' },
  { to: '/leaderboard', label: 'Leaderboard' },
  { to: '/frs', label: 'My FRS' },
]

function WalletButton({ full = false }) {
  const account        = useCurrentAccount()
  const wallets        = useWallets()
  const { mutate: connect }    = useConnectWallet()
  const { mutate: disconnect } = useDisconnectWallet()

  if (account) {
    const short = `${account.address.slice(0, 6)}…${account.address.slice(-4)}`
    return (
      <button
        className={full ? 'btn-ghost btn-full' : 'btn-ghost btn-sm'}
        onClick={() => disconnect()}
      >
        {short}
      </button>
    )
  }

  const firstWallet = wallets[0]
  return (
    <button
      className={full ? 'btn-primary btn-full' : 'btn-primary btn-sm'}
      onClick={() => firstWallet && connect({ wallet: firstWallet })}
    >
      Connect Wallet
    </button>
  )
}

export default function NavBar() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header style={{
      position: 'fixed', top: 0, left: 0, right: 0, zIndex: 100,
      height: 'var(--nav-height)',
      background: 'var(--carbon)',
      borderBottom: '1px solid var(--border-dark)',
      display: 'flex', alignItems: 'center',
    }}>
      <div className="container" style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        {/* Logo */}
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <ApexLogo />
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 300, color: 'var(--polar-white)', letterSpacing: -0.5 }}>
            APEX
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav style={{ display: 'none', gap: 32, alignItems: 'center' }} className="desktop-nav">
          {navLinks.map(({ to, label }) => (
            <NavLink key={to} to={to} style={({ isActive }) => ({
              fontFamily: 'var(--font-mono)',
              fontSize: 13,
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              color: isActive ? 'var(--polar-white)' : 'var(--stone-grey)',
              transition: 'color 0.15s',
            })}>
              {label}
            </NavLink>
          ))}
        </nav>

        {/* Right actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'none' }} className="desktop-wallet">
            <WalletButton />
          </div>
          {/* Hamburger */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            style={{ background: 'none', border: 'none', color: 'var(--polar-white)', cursor: 'pointer', padding: 8 }}
            className="hamburger-btn"
            aria-label="Menu"
          >
            {menuOpen ? (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <path d="M4 4l12 12M16 4L4 16" stroke="currentColor" strokeWidth="1.5" />
              </svg>
            ) : (
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                <rect y="4" width="20" height="1.5" fill="currentColor" />
                <rect y="9.25" width="20" height="1.5" fill="currentColor" />
                <rect y="14.5" width="20" height="1.5" fill="currentColor" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile dropdown menu */}
      {menuOpen && (
        <div style={{
          position: 'absolute', top: 'var(--nav-height)', left: 0, right: 0,
          background: 'var(--ash)', borderBottom: '1px solid var(--border-dark)',
          display: 'flex', flexDirection: 'column', zIndex: 99,
        }}>
          {navLinks.map(({ to, label }) => (
            <NavLink
              key={to} to={to}
              onClick={() => setMenuOpen(false)}
              style={({ isActive }) => ({
                padding: '14px 24px',
                fontFamily: 'var(--font-mono)',
                fontSize: 13,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                color: isActive ? 'var(--turbo-orange)' : 'var(--polar-white)',
                borderBottom: '1px solid var(--border-dark)',
              })}
            >
              {label}
            </NavLink>
          ))}
          <div style={{ padding: '14px 24px' }}>
            <WalletButton full />
          </div>
        </div>
      )}

      <style>{`
        @media (min-width: 768px) {
          .desktop-nav { display: flex !important; }
          .hamburger-btn { display: none !important; }
          .desktop-wallet { display: inline-flex !important; }
        }
      `}</style>
    </header>
  )
}

function ApexLogo() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <polygon points="12,2 22,20 2,20" stroke="#ff7817" strokeWidth="1.5" fill="none" />
      <line x1="12" y1="8" x2="12" y2="16" stroke="#ff7817" strokeWidth="1.5" />
    </svg>
  )
}
