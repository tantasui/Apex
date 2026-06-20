import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { useCurrentAccount } from '@mysten/dapp-kit'
import { LineChart, Line, ResponsiveContainer, YAxis } from 'recharts'
import { fetchFrsProfile, fetchAccuracyHistory, fetchUserPoolHistory, bpsToPercent, tierLabel } from '../api/client'

const TIER_THRESHOLDS = { observer: 0, analyst: 5500, expert: 6500, apex: 7500 }
const TIER_ORDER = ['observer', 'analyst', 'expert', 'apex']

function tierProgress(bps, tier) {
  const idx = TIER_ORDER.indexOf(tier)
  if (idx >= 3) return 100
  const current = Object.values(TIER_THRESHOLDS)[idx]
  const next    = Object.values(TIER_THRESHOLDS)[idx + 1]
  if (next === current) return 100
  return Math.min(100, Math.round(((bps - current) / (next - current)) * 100))
}

export default function FRSProfilePage() {
  const { address: routeAddr } = useParams()
  const account  = useCurrentAccount()
  const address  = routeAddr ?? account?.address

  const [profile, setProfile]   = useState(null)
  const [history, setHistory]   = useState([])
  const [pools,   setPools]     = useState([])
  const [loading, setLoading]   = useState(false)
  const [error,   setError]     = useState(null)

  useEffect(() => {
    if (!address) return
    setLoading(true)
    setError(null)
    Promise.all([
      fetchFrsProfile(address),
      fetchAccuracyHistory(address),
      fetchUserPoolHistory(address),
    ])
      .then(([p, h, pl]) => {
        setProfile(p)
        setHistory((h.history ?? []).map((e, i) => ({
          name: `#${i + 1}`,
          accuracy: e.lifetime_accuracy_bps / 100,
        })))
        setPools(pl.pools ?? [])
        setLoading(false)
      })
      .catch(e => { setError(e.message); setLoading(false) })
  }, [address])

  if (!address) {
    return (
      <div className="page-wrapper">
        <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
          <p className="text-body c-stone" style={{ marginBottom: 16 }}>Connect your wallet to view your FRS profile.</p>
          <p className="text-body-sm c-stone">Or append /{'{address}'} to view any forecaster's record.</p>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="page-wrapper">
        <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
          <p className="text-body c-stone">Loading FRS profile…</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="page-wrapper">
        <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
          <p className="text-body c-stone" style={{ marginBottom: 8 }}>Could not load profile.</p>
          <p className="text-body-sm c-stone">{error}</p>
        </div>
      </div>
    )
  }

  const tier        = profile ? tierLabel(profile.tier) : 'observer'
  const bps         = profile?.lifetime_accuracy_bps ?? 0
  const poolCount   = profile?.pool_count ?? 0
  const bestStreak  = profile?.best_streak ?? 0
  const totalEarned = parseInt(profile?.total_earned ?? 0) / 1_000_000
  const progress    = tierProgress(bps, tier)
  const nextTier    = TIER_ORDER[TIER_ORDER.indexOf(tier) + 1] ?? 'apex'
  const shortAddr   = `${address.slice(0, 6)}…${address.slice(-4)}`

  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>

        <div style={{ marginBottom: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <span className="text-label c-stone">{shortAddr}</span>
          </div>
          <p className="text-label c-stone" style={{ letterSpacing: '0.12em', marginBottom: 16 }}>PRECISION OPERATOR</p>
          <h1 className="text-display" style={{ color: 'var(--polar-white)', textTransform: 'uppercase' }}>
            {tier}
          </h1>
        </div>

        <div style={{ marginBottom: 40 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span className="text-body-sm c-stone">TIER PROGRESS</span>
            <span className="text-body-sm c-stone">{progress}% TO {nextTier.toUpperCase()}</span>
          </div>
          <div style={{ height: 4, background: 'rgba(255,255,255,0.1)', width: '100%' }}>
            <div style={{ height: '100%', width: `${progress}%`, background: 'var(--turbo-orange)' }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 4, marginBottom: 4 }}>
          {[
            { label: 'POOLS COMPLETED',   value: poolCount },
            { label: 'LIFETIME ACCURACY', value: `${bpsToPercent(bps)}%` },
            { label: 'BEST STREAK',       value: `${bestStreak > 0 ? '🔥 ' : ''}${bestStreak}` },
            { label: 'TOTAL EARNED',      value: `${totalEarned.toLocaleString()} dUSDC` },
          ].map((stat, i) => (
            <div key={i} className="card-dark" style={{ padding: '16px 20px', border: '1px solid var(--border-dark)' }}>
              <p className="text-body-sm" style={{ color: 'var(--polar-white)', marginBottom: 8 }}>{stat.label}</p>
              <p className="text-body" style={{ color: 'var(--polar-white)' }}>{stat.value}</p>
            </div>
          ))}
        </div>

        {history.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 4, marginBottom: 4 }}>
            <div className="card-dark" style={{ padding: '16px 20px', border: '1px solid var(--border-dark)' }}>
              <p className="text-body-sm" style={{ color: 'var(--polar-white)', marginBottom: 16 }}>ACCURACY HISTORY</p>
              <div style={{ height: 180, width: '100%' }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={history} margin={{ top: 5, right: 0, left: 0, bottom: 5 }}>
                    <YAxis domain={[0, 100]} hide />
                    <Line type="monotone" dataKey="accuracy" stroke="var(--turbo-orange)" strokeWidth={2} dot={false} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <p className="text-label c-stone" style={{ marginTop: 16 }}>{history.length} POOLS CHARTED</p>
            </div>
          </div>
        )}

        {pools.length > 0 && (
          <div className="card-dark" style={{ border: '1px solid var(--border-dark)', overflow: 'hidden' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid var(--border-dark)' }}>
              <p className="text-body-sm" style={{ color: 'var(--polar-white)' }}>POOL SETTLEMENT HISTORY</p>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 600 }}>
                <thead>
                  <tr style={{ background: 'var(--carbon)' }}>
                    {['POOL ID', 'STATE', 'ACCURACY', 'PAYOUT'].map(h => (
                      <th key={h} className="text-body-sm" style={{ color: 'var(--polar-white)', padding: '12px 20px', textAlign: 'left', fontWeight: 400, borderBottom: '1px solid var(--border-dark)' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {pools.map((pool, i) => {
                    const acc    = pool.acc_score ? parseFloat(pool.acc_score) / 10_000_000 : null
                    const payout = pool.apex_payout ? parseInt(pool.apex_payout) / 1_000_000 : 0
                    return (
                      <tr key={i} style={{ borderBottom: i !== pools.length - 1 ? '1px solid var(--border-dark)' : 'none' }}>
                        <td className="text-body-sm c-stone font-mono" style={{ padding: '16px 20px', fontSize: 12 }}>
                          {pool.pool_id.slice(0, 10)}…
                        </td>
                        <td className="text-body-sm" style={{ color: 'var(--polar-white)', padding: '16px 20px', textTransform: 'uppercase' }}>
                          {pool.pool_state}
                        </td>
                        <td className="text-body-sm" style={{ color: 'var(--polar-white)', padding: '16px 20px' }}>
                          {acc !== null ? `${acc.toFixed(1)}%` : '—'}
                        </td>
                        <td className="text-body-sm" style={{ color: payout > 0 ? 'var(--turbo-orange)' : 'var(--stone-grey)', padding: '16px 20px' }}>
                          {payout > 0 ? `+${payout.toLocaleString()} dUSDC` : '—'}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {!loading && pools.length === 0 && (
          <div className="card-dark" style={{ padding: '40px 20px', textAlign: 'center', border: '1px solid var(--border-dark)' }}>
            <p className="text-body c-stone">No pools participated in yet.</p>
            <p className="text-body-sm c-stone" style={{ marginTop: 8 }}>Commit to a pool to start building your FRS.</p>
          </div>
        )}

      </div>
    </div>
  )
}
