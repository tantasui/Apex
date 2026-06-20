import { useState, useEffect, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useCurrentAccount } from '@mysten/dapp-kit'
import { fetchPoolResults } from '../api/client'

// 1e9-scaled oracle price → USD number
const fromOracle = v => parseInt(v) / 1_000_000_000
// 1e9-scaled score fraction → percentage string (e.g. 962000000 → "96.2")
const toAccPct  = v => v ? (parseInt(v) / 1e7).toFixed(1) : null
// 1e9-scaled bonus → multiplier string (e.g. 2410000000 → "2.41")
const toBonus   = v => v ? (parseInt(v) / 1e9).toFixed(2) : null
// micro-dUSDC string → dUSDC integer
const toDusdc   = v => v ? Math.round(parseInt(v) / 1_000_000) : 0

function useCountUp(target, duration = 800, start = false) {
  const [value, setValue] = useState(0)
  useEffect(() => {
    if (!start || !target) return
    let startTime = null
    const step = (timestamp) => {
      if (!startTime) startTime = timestamp
      const progress = Math.min((timestamp - startTime) / duration, 1)
      setValue(Math.floor(progress * target))
      if (progress < 1) requestAnimationFrame(step)
      else setValue(target)
    }
    requestAnimationFrame(step)
  }, [target, duration, start])
  return value
}

function shortAddr(addr) {
  if (!addr) return '—'
  return addr.slice(0, 6) + '...' + addr.slice(-4)
}

function formatExpiry(ms) {
  if (!ms) return 'TBD'
  return new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}

export default function ResultsPage() {
  const { id }      = useParams()
  const navigate    = useNavigate()
  const account     = useCurrentAccount()

  const [apiData,      setApiData]      = useState(null)
  const [loading,      setLoading]      = useState(true)
  const [error,        setError]        = useState(null)
  const [animStarted,  setAnimStarted]  = useState(false)
  const payoutRef = useRef(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    fetchPoolResults(id)
      .then(setApiData)
      .catch(setError)
      .finally(() => setLoading(false))
  }, [id])

  useEffect(() => {
    if (apiData) {
      const t = setTimeout(() => setAnimStarted(true), 300)
      return () => clearTimeout(t)
    }
  }, [apiData])

  if (loading) return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
        <span className="spinner" />
        <p className="text-body-sm c-stone" style={{ marginTop: 16 }}>Loading results...</p>
      </div>
    </div>
  )

  if (error || !apiData) return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
        <p className="text-subhead c-stone" style={{ marginBottom: 16 }}>Results not available</p>
        <button className="btn-ghost" onClick={() => navigate('/pools')}>← Back to pools</button>
      </div>
    </div>
  )

  const { pool, results } = apiData
  const oracleRaw    = pool.oracle_results?.[0]
  const oracleResult = oracleRaw ? fromOracle(oracleRaw) : 0
  const totalWeight  = parseFloat(pool.total_weight || '0')
  const expiry       = formatExpiry(pool.oracle_expiry_ms)

  // Ranked rows for the table
  const rows = results.map(r => {
    const isUser = account && r.participant.toLowerCase() === account.address.toLowerCase()
    const prediction = r.predicted_prices?.[0] ? fromOracle(r.predicted_prices[0]) : null
    const accPct     = toAccPct(r.acc_score)
    const timeMul    = toBonus(r.time_bonus)
    const weight     = r.composite_weight ? parseFloat(r.composite_weight) : 0
    const payout     = toDusdc(r.apex_payout)
    return { rank: r.rank, participant: r.participant, isUser, prediction, accPct, timeMul, weight, payout }
  })

  // Current user's row (null if not participated or not connected)
  const userRow = account
    ? rows.find(r => r.participant.toLowerCase() === account.address.toLowerCase()) ?? null
    : null

  const userShare = (userRow && totalWeight > 0)
    ? (userRow.weight / totalWeight * 100).toFixed(1)
    : '0'

  const oracleAnim = useCountUp(Math.round(oracleResult), 1200, animStarted)
  const payoutAnim = useCountUp(userRow?.payout ?? 0, 800, animStarted)

  const poolLabel = expiry !== 'TBD' ? `BTC · ${expiry.toUpperCase()}` : pool.pool_id.slice(0, 12) + '…'

  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 40, paddingBottom: 60 }}>

        {/* Breadcrumb */}
        <p className="text-label c-stone" style={{ marginBottom: 24 }}>
          <Link to="/pools" style={{ color: 'var(--stone-grey)' }}>Pools</Link>
          <span style={{ margin: '0 8px' }}>/</span>
          <span style={{ color: 'var(--polar-white)' }}>{poolLabel}</span>
          <span style={{ margin: '0 8px' }}>/</span>
          <span style={{ color: 'var(--polar-white)' }}>Results</span>
        </p>

        {/* Oracle Result Hero */}
        <div style={{ textAlign: 'center', padding: '48px 0', borderBottom: '1px solid var(--border-dark)', marginBottom: 40 }}>
          <p className="text-label c-stone" style={{ marginBottom: 12, letterSpacing: '0.12em' }}>ORACLE SETTLED AT</p>
          <p style={{
            fontFamily: 'var(--font-display)',
            fontSize: 'clamp(52px, 8vw, 80px)',
            fontWeight: 300,
            letterSpacing: '-0.02em',
            color: 'var(--polar-white)',
            lineHeight: 0.95,
            marginBottom: 12,
            fontVariantNumeric: 'tabular-nums',
          }}>
            ${oracleAnim.toLocaleString()}
          </p>
          <p className="text-data-sm c-stone">BTC Price · {expiry}</p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 32 }}>

          {/* User Score Breakdown */}
          <div>
            <h2 className="text-label" style={{ color: 'var(--polar-white)', marginBottom: 16 }}>YOUR SCORE</h2>
            {userRow ? (
              <div className="card-ash" style={{ padding: 24 }}>
                <div className="score-row">
                  <div>
                    <p className="text-body-sm" style={{ color: 'var(--polar-white)' }}>Accuracy</p>
                    <p className="text-caption c-stone">
                      Your prediction: ${userRow.prediction?.toLocaleString(undefined, { maximumFractionDigits: 0 }) ?? '—'} vs ${Math.round(oracleResult).toLocaleString()}
                    </p>
                  </div>
                  <span className="font-mono" style={{ fontSize: 18, color: 'var(--success)' }}>
                    {userRow.accPct ?? '—'}%
                  </span>
                </div>
                <div className="score-row">
                  <div>
                    <p className="text-body-sm" style={{ color: 'var(--polar-white)' }}>Time Bonus</p>
                    <p className="text-caption c-stone">Earlier commit = higher multiplier</p>
                  </div>
                  <span className="font-mono" style={{ fontSize: 18, color: 'var(--turbo-orange)' }}>
                    {userRow.timeMul ?? '—'}×
                  </span>
                </div>

                <div style={{ margin: '20px 0', height: 1, background: 'rgba(255,255,255,0.08)' }} />

                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <span className="text-body-sm c-stone">Composite Weight</span>
                  <span className="text-data-sm" style={{ color: 'var(--polar-white)' }}>
                    {userRow.weight.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 20 }}>
                  <span className="text-body-sm c-stone">Your Share</span>
                  <span className="text-data-sm c-stone">{userShare}% of prize pool</span>
                </div>

                <div style={{ textAlign: 'center', padding: '16px 0', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                  <p className="text-label-sm c-stone" style={{ marginBottom: 8 }}>YOUR PAYOUT</p>
                  <p ref={payoutRef} className="font-mono" style={{ fontSize: 40, fontWeight: 500, color: 'var(--success)', lineHeight: 1 }}>
                    {payoutAnim.toLocaleString()} dUSDC
                  </p>
                </div>

                <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <button className="btn-ghost btn-full" onClick={() => navigate('/frs')}>View My FRS</button>
                </div>
              </div>
            ) : (
              <div className="card-ash" style={{ padding: 24, textAlign: 'center' }}>
                <p className="text-body-sm c-stone">
                  {account ? 'You did not participate in this pool.' : 'Connect your wallet to see your score.'}
                </p>
              </div>
            )}
          </div>

          {/* Ranked Table */}
          <div>
            <h2 className="text-label" style={{ color: 'var(--polar-white)', marginBottom: 16 }}>
              {userRow
                ? `RANK #${userRow.rank} OF ${results.length}`
                : `${results.length} FORECASTERS`}
            </h2>

            <div className="card-dark" style={{ overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 480 }}>
                  <thead>
                    <tr style={{ background: 'var(--ash)' }}>
                      {['RANK', 'FORECASTER', 'PREDICTION', 'ACCURACY', 'WEIGHT', 'PAYOUT'].map(h => (
                        <th key={h} className="text-label-sm c-stone" style={{ padding: '10px 12px', textAlign: 'left', fontWeight: 400 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr
                        key={r.participant}
                        style={{
                          borderBottom: '1px solid rgba(255,255,255,0.04)',
                          background: r.isUser ? 'var(--ash)' : 'transparent',
                          borderLeft: r.isUser ? '2px solid var(--turbo-orange)' : '2px solid transparent',
                        }}
                      >
                        <td className="font-mono" style={{
                          padding: '10px 12px',
                          fontSize: r.rank <= 3 ? 22 : 14,
                          color: r.rank === 1 ? 'var(--polar-white)' : 'var(--stone-grey)',
                          fontFamily: r.rank <= 3 ? 'var(--font-display)' : 'var(--font-mono)',
                          fontStyle: r.rank <= 3 ? 'italic' : 'normal',
                          fontWeight: 300,
                        }}>
                          {String(r.rank).padStart(2, '0')}
                        </td>
                        <td className="text-data-sm" style={{ padding: '10px 12px', color: r.isUser ? 'var(--turbo-orange)' : 'var(--polar-white)' }}>
                          {shortAddr(r.participant)}{r.isUser ? ' (YOU)' : ''}
                        </td>
                        <td className="text-data-sm" style={{ padding: '10px 12px', color: 'var(--polar-white)' }}>
                          {r.prediction != null ? '$' + Math.round(r.prediction).toLocaleString() : '—'}
                        </td>
                        <td className="text-data-sm" style={{ padding: '10px 12px', color: parseFloat(r.accPct) >= 90 ? 'var(--success)' : 'var(--polar-white)' }}>
                          {r.accPct != null ? r.accPct + '%' : '—'}
                        </td>
                        <td className="text-data-sm c-stone" style={{ padding: '10px 12px' }}>
                          {r.weight > 0 ? r.weight.toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—'}
                        </td>
                        <td className="font-mono" style={{ padding: '10px 12px', fontSize: 14, color: 'var(--success)' }}>
                          {r.payout > 0 ? r.payout.toLocaleString() + ' dUSDC' : '—'}
                        </td>
                      </tr>
                    ))}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={6} style={{ padding: 24, textAlign: 'center' }} className="text-body-sm c-stone">
                          No revealed entries yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
