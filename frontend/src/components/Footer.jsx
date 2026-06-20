import { Link } from 'react-router-dom'

export default function Footer() {
  return (
    <footer style={{
      background: 'var(--carbon)',
      borderTop: '1px solid var(--border-dark)',
      padding: '40px 0',
      marginTop: 'auto',
    }}>
      <div className="container">
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 40,
          marginBottom: 32,
        }}>
          {/* Brand */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <polygon points="12,2 22,20 2,20" stroke="#ff7817" strokeWidth="1.5" fill="none" />
                <line x1="12" y1="8" x2="12" y2="16" stroke="#ff7817" strokeWidth="1.5" />
              </svg>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 300, color: 'var(--polar-white)' }}>APEX</span>
            </div>
            <p className="text-body-sm c-stone" style={{ maxWidth: 220, lineHeight: 1.6 }}>
              Precision forecasting on Sui / DeepBook Predict. Earn based on accuracy.
            </p>
          </div>

          {/* Links */}
          <div>
            <p className="text-label c-stone" style={{ marginBottom: 16 }}>Platform</p>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[
                { to: '/pools', label: 'Open Pools' },
                { to: '/leaderboard', label: 'Leaderboard' },
                { to: '/frs', label: 'My FRS' },
              ].map(({ to, label }) => (
                <li key={to}>
                  <Link to={to} className="text-body-sm c-stone" style={{ transition: 'color 0.15s' }}
                    onMouseEnter={e => e.target.style.color = 'var(--turbo-orange)'}
                    onMouseLeave={e => e.target.style.color = 'var(--stone-grey)'}>
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Legal */}
          <div>
            <p className="text-label c-stone" style={{ marginBottom: 16 }}>Legal</p>
            <ul style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {['Terms', 'Privacy', 'Docs'].map(item => (
                <li key={item}>
                  <a href="#" className="text-body-sm c-stone" style={{ transition: 'color 0.15s' }}
                    onMouseEnter={e => e.target.style.color = 'var(--turbo-orange)'}
                    onMouseLeave={e => e.target.style.color = 'var(--stone-grey)'}>
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="divider" style={{ marginBottom: 20 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <p className="text-caption c-stone">© 2026 APEX Protocol. All rights reserved.</p>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--success)', animation: 'pulse 2s infinite' }} />
            <span className="text-label c-stone">SYSTEM OPERATIONAL</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
