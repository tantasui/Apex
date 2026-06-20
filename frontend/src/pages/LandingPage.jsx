import { Link } from 'react-router-dom'
import { useState, useEffect } from 'react'
import PoolCard from '../components/PoolCard'
import { fetchPools, fetchHeroStats } from '../api/client'
import { STATS_BAR } from '../data/mockData'

export default function LandingPage() {
  const [featuredPools, setFeaturedPools] = useState([])
  const [stats, setStats] = useState(null)

  useEffect(() => {
    fetchPools({ state: 'open' }).then(pools => setFeaturedPools(pools.slice(0, 3))).catch(() => {})
    fetchHeroStats().then(setStats).catch(() => {})
  }, [])

  const activePools = stats?.active_pools ?? STATS_BAR.activePools
  const escrow      = stats ? Math.round(parseInt(stats.total_escrow) / 1_000_000).toLocaleString() : STATS_BAR.escrow
  const forecasters = stats?.forecasters ?? STATS_BAR.forecasters
  const topTier     = stats?.top_tier ?? STATS_BAR.topTier

  return (
    <div className="page-wrapper">
      {/* ── Hero ─────────────────────────────────────────────────────── */}
      <section
        className="terminal-grid"
        style={{
          position: 'relative', overflow: 'hidden',
          minHeight: 'calc(100dvh - var(--nav-height))',
          display: 'flex', alignItems: 'center',
        }}
      >
        {/* Ambient glow sphere */}
        <div className="glow-sphere" />

        <div className="container" style={{ position: 'relative', zIndex: 1, width: '100%', textAlign: 'center' }}>
          <p className="text-label c-orange animate-fade-up" style={{ marginBottom: 16, animationDelay: '0.05s' }}>
            Built on Sui / DeepBook Predict
          </p>

          <h1
            className="animate-fade-up"
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(48px, 8vw, 80px)',
              fontWeight: 300,
              lineHeight: 0.95,
              letterSpacing: '-0.02em',
              color: 'var(--polar-white)',
              marginBottom: 24,
              animationDelay: '0.1s',
            }}
          >
            Predict with<br />precision. <span style={{ color: 'var(--turbo-orange)' }}>///</span>
          </h1>

          <p
            className="text-body-lg c-stone animate-fade-up"
            style={{ maxWidth: 520, margin: '0 auto 36px', animationDelay: '0.2s' }}
          >
            Commit sealed predictions. Reveal your edge. Earn based on how right you were.
          </p>

          <div className="animate-fade-up" style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap', animationDelay: '0.3s' }}>
            <Link to="/pools">
              <button className="btn-primary" style={{ fontSize: 15, padding: '12px 28px' }}>
                Connect Wallet
              </button>
            </Link>
            <Link to="/pools">
              <button className="btn-ghost" style={{ fontSize: 15, padding: '12px 28px' }}>
                View Open Pools →
              </button>
            </Link>
          </div>

          {/* Stats bar */}
          <div
            className="animate-fade-up card-dark"
            style={{
              marginTop: 60, display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              animationDelay: '0.4s',
            }}
          >
            {[
              { value: activePools, label: 'Active Pools' },
              { value: `${escrow} dUSDC`, label: 'In Escrow' },
              { value: forecasters, label: 'Forecasters' },
              { value: topTier, label: 'Top Tier' },
            ].map(({ value, label }, i) => (
              <div
                key={label}
                style={{
                  padding: '20px 16px', textAlign: 'center',
                  borderRight: i < 3 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                }}
              >
                <p className="font-mono" style={{ fontSize: 22, fontWeight: 500, color: 'var(--polar-white)', marginBottom: 4 }}>
                  {value}
                </p>
                <p className="text-label-sm c-stone">{label}</p>
              </div>
            ))}
          </div>

          {/* Stats bar mobile: 2 col */}
          <style>{`
            @media (max-width: 600px) {
              .stats-bar-grid { grid-template-columns: repeat(2,1fr) !important; }
            }
          `}</style>
        </div>
      </section>

      {/* ── Live Pool Preview ─────────────────────────────────────────── */}
      <section style={{ padding: '60px 0', background: 'var(--carbon)' }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h2 className="text-heading" style={{ fontSize: 28 }}>Open Pools</h2>
            <Link to="/pools">
              <button className="btn-ghost btn-sm">View All →</button>
            </Link>
          </div>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: 16,
          }}>
            {featuredPools.map(pool => (
              <PoolCard key={pool.id} pool={pool} featured />
            ))}
          </div>
        </div>
      </section>

      {/* ── How It Works ─────────────────────────────────────────────── */}
      <section style={{ padding: '80px 0', background: 'var(--carbon)', borderTop: '1px solid var(--border-dark)' }}>
        <div className="container">
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 40 }}>
            <h2 className="text-label" style={{ color: 'var(--polar-white)', letterSpacing: '0.12em', fontSize: 12 }}>
              PROTOCOL ARCHITECTURE
            </h2>
            <div style={{ flex: 1, height: 1, background: 'rgba(255,255,255,0.08)' }} />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 4 }}>
            {[
              {
                step: '01', icon: '◻',
                title: 'Commit',
                body: 'Seal your prediction with a cryptographic hash. Lock in your dUSDC stake. Your prediction is hidden from all other forecasters.',
              },
              {
                step: '02', icon: '◈',
                title: 'Reveal',
                body: 'After the deadline, reveal your prediction. The contract verifies it against your original commitment. Your stake is released.',
              },
              {
                step: '03', icon: '◉',
                title: 'Earn',
                body: 'Prizes are distributed by accuracy × timing × conviction. Your FRS updates permanently on-chain based on results.',
              },
            ].map(({ step, icon, title, body }, i) => (
              <div key={step} style={{ display: 'flex', alignItems: 'stretch', gap: 0 }}>
                <div
                  className="card-dark"
                  style={{ padding: '24px 20px', flex: 1 }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 }}>
                    <span className="font-mono" style={{ fontSize: 32, fontWeight: 400, color: 'var(--turbo-orange)', lineHeight: 1 }}>
                      {step}
                    </span>
                    <span style={{ color: 'var(--steel)', fontSize: 20 }}>{icon}</span>
                  </div>
                  <h3 className="text-label" style={{ color: 'var(--polar-white)', marginBottom: 10, fontSize: 14 }}>
                    {title}
                  </h3>
                  <p className="text-body-sm c-stone" style={{ lineHeight: 1.6 }}>{body}</p>
                </div>
                {i < 2 && (
                  <div style={{
                    display: 'flex', alignItems: 'center', padding: '0 2px',
                    color: 'var(--turbo-orange)', fontSize: 18, fontWeight: 700,
                    flexShrink: 0,
                  }}>
                    <span style={{ transform: 'rotate(0deg)' }}>→</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FRS Tiers CTA ─────────────────────────────────────────────── */}
      <section style={{ padding: '80px 0', borderTop: '1px solid var(--border-dark)' }}>
        <div className="container" style={{ textAlign: 'center' }}>
          <p className="text-label c-orange" style={{ marginBottom: 12 }}>FORECASTER REPUTATION SCORE</p>
          <h2 className="text-heading" style={{ marginBottom: 16, color: 'var(--polar-white)' }}>
            Build your on-chain reputation
          </h2>
          <p className="text-body-lg c-stone" style={{ maxWidth: 520, margin: '0 auto 40px', lineHeight: 1.6 }}>
            Accuracy compounds into a permanent FRS score. Every pool you join either builds or tests your reputation.
          </p>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 2, maxWidth: 800, margin: '0 auto 40px' }}>
            {[
              { tier: 'Observer', req: 'Any participation', color: 'var(--stone-grey)' },
              { tier: 'Analyst', req: '10+ pools · 55%+ accuracy', color: 'var(--ghost)' },
              { tier: 'Expert', req: '30+ pools · 65%+ accuracy', color: 'var(--polar-white)' },
              { tier: 'Apex', req: '75+ pools · 75%+ accuracy', color: 'var(--turbo-orange)' },
            ].map(({ tier, req, color }) => (
              <div key={tier} className="card-dark" style={{ padding: '20px 16px', textAlign: 'left' }}>
                <p className="font-mono" style={{ fontSize: 16, fontWeight: 500, color, marginBottom: 8 }}>{tier}</p>
                <p className="text-caption c-stone" style={{ lineHeight: 1.5 }}>{req}</p>
              </div>
            ))}
          </div>

          <Link to="/pools">
            <button className="btn-primary" style={{ padding: '14px 32px', fontSize: 16 }}>
              Start Forecasting →
            </button>
          </Link>
        </div>
      </section>
    </div>
  )
}
