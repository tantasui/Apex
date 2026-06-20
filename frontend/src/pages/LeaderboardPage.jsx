import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import TierBadge from '../components/TierBadge'
import { fetchLeaderboard, bpsToPercent, tierLabel } from '../api/client'
import { TIER_CONFIG } from '../data/mockData'

const FILTERS = [
  { label: 'All Time', period: 'all' },
  { label: 'Month',    period: '30d' },
  { label: 'Week',     period: '7d' },
]

export default function LeaderboardPage() {
  const [activeFilter, setActiveFilter] = useState('all')
  const [data, setData]       = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    fetchLeaderboard({ period: activeFilter })
      .then(d => { if (!cancelled) { setData(d); setLoading(false) } })
      .catch(e => { if (!cancelled) { setError(e.message); setLoading(false) } })
    return () => { cancelled = true }
  }, [activeFilter])

  const rows = data?.leaderboard ?? []
  const top3 = rows.slice(0, 3)
  const rest  = rows.slice(3)

  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 40, paddingBottom: 100 }}>
        <h1 className="text-heading-lg" style={{ color: 'var(--polar-white)', marginBottom: 8 }}>
          Leaderboard
        </h1>
        <p className="text-label" style={{ color: 'var(--stone-grey)', letterSpacing: '0.12em', marginBottom: 24 }}>
          GLOBAL RANKINGS & PERFORMANCE METRICS
        </p>

        <div style={{ display: 'flex', border: '1px solid var(--border-dark)', width: 'fit-content', marginBottom: 32 }}>
          {FILTERS.map(({ label, period }, i) => (
            <button
              key={period}
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: 18,
                padding: '10px 24px',
                background: activeFilter === period ? 'rgba(255,255,255,0.06)' : 'transparent',
                color: activeFilter === period ? 'var(--turbo-orange)' : 'var(--polar-white)',
                borderRight: i !== FILTERS.length - 1 ? '1px solid var(--border-dark)' : 'none',
                transition: 'all 0.2s',
              }}
              onClick={() => setActiveFilter(period)}
            >
              {label}
            </button>
          ))}
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
          gap: 4,
          marginBottom: 32,
        }}>
          {Object.entries(TIER_CONFIG).reverse().map(([key, tier], i) => (
            <div key={key} className="card-dark" style={{ padding: '16px 20px', borderLeft: key === 'apex' ? '2px solid var(--turbo-orange)' : 'none' }}>
              <p className="text-label-sm c-stone" style={{ marginBottom: 6 }}>Tier {String(4 - i).padStart(2, '0')}</p>
              <p className="text-body" style={{ color: tier.color, fontWeight: 500 }}>{tier.label}</p>
              {data?.tiers && (
                <p className="text-label-sm c-stone" style={{ marginTop: 4 }}>
                  {data.tiers[key] ?? 0} forecasters
                </p>
              )}
            </div>
          ))}
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <p className="text-body c-stone">Loading rankings…</p>
          </div>
        )}

        {error && (
          <div style={{ textAlign: 'center', padding: '60px 0' }}>
            <p className="text-body c-stone" style={{ marginBottom: 8 }}>Could not load leaderboard.</p>
            <p className="text-body-sm c-stone">{error}</p>
          </div>
        )}

        {!loading && !error && rows.length === 0 && (
          <div className="card-dark" style={{ padding: '60px 20px', textAlign: 'center' }}>
            <p className="text-body c-stone">No forecasters ranked yet.</p>
            <p className="text-body-sm c-stone" style={{ marginTop: 8 }}>Complete a pool to earn your rank.</p>
          </div>
        )}

        {!loading && !error && rows.length > 0 && (
          <div className="card-dark" style={{ overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 800 }}>
                <thead>
                  <tr style={{ background: 'var(--ash)' }}>
                    {['Rank', 'Forecaster', 'Tier', 'Accuracy'].map(h => (
                      <th key={h} className="text-body-sm" style={{ color: 'var(--polar-white)', padding: '16px 20px', textAlign: 'left', fontWeight: 400 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {top3.map((row) => (
                    <tr key={row.rank} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '16px 20px', width: 80 }}>
                        <span style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 48,
                          fontStyle: 'italic',
                          fontWeight: 200,
                          color: 'var(--turbo-orange)',
                          lineHeight: 1,
                        }}>
                          0{row.rank}
                        </span>
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <Link to={`/frs/${row.participant}`} style={{ color: 'var(--polar-white)', textDecoration: 'none' }}>
                          <p className="text-body-sm" style={{ fontWeight: 500, marginBottom: 4 }}>
                            {row.participant.slice(0, 6)}…{row.participant.slice(-4)}
                          </p>
                          <p className="text-label" style={{ color: 'var(--stone-grey)' }}>
                            {row.pool_count} POOLS · {row.tier_label}
                          </p>
                        </Link>
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <TierBadge tier={tierLabel(row.tier)} />
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <span className="font-mono" style={{ fontSize: 16, color: 'var(--polar-white)' }}>
                          +{bpsToPercent(row.lifetime_accuracy_bps)}%
                        </span>
                      </td>
                    </tr>
                  ))}

                  {rest.length > 0 && (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', padding: '16px 0', color: 'var(--stone-grey)', letterSpacing: '0.4em' }}>
                        ••••••••••••
                      </td>
                    </tr>
                  )}

                  {rest.map((row) => (
                    <tr key={row.rank} style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                      <td className="font-mono" style={{ padding: '16px 20px', fontSize: 14, color: 'var(--polar-white)' }}>
                        {String(row.rank).padStart(2, '0')}
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <Link to={`/frs/${row.participant}`} style={{ color: 'var(--polar-white)', textDecoration: 'none' }}>
                          <p className="text-body-sm" style={{ fontWeight: 500 }}>
                            {row.participant.slice(0, 6)}…{row.participant.slice(-4)}
                          </p>
                        </Link>
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <TierBadge tier={tierLabel(row.tier)} />
                      </td>
                      <td style={{ padding: '16px 20px' }}>
                        <span className="font-mono" style={{ fontSize: 14, color: 'var(--polar-white)' }}>
                          +{bpsToPercent(row.lifetime_accuracy_bps)}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {data && (
          <p className="text-label-sm c-stone" style={{ marginTop: 16, textAlign: 'right' }}>
            {data.total ?? 0} ranked forecasters
          </p>
        )}
      </div>
    </div>
  )
}
