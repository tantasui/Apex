import { useNavigate } from 'react-router-dom'
import CountdownTimer from './CountdownTimer'
import TierBadge from './TierBadge'

export default function PoolCard({ pool, featured = false }) {
  const navigate = useNavigate()

  const stateBadge = {
    open:    <span className="badge badge-open">OPEN</span>,
    reveal:  <span className="badge badge-reveal">REVEAL PHASE</span>,
    locked:  <span className="badge badge-settled">LOCKED</span>,
    settled: <span className="badge badge-settled">SETTLED</span>,
  }[pool.state]

  const deadlineForCountdown = pool.state === 'reveal'
    ? pool.revealDeadline
    : pool.commitDeadline

  const countdownLabel = pool.state === 'reveal' ? 'REVEAL CLOSES IN' : 'CLOSES IN'

  const renderActionButton = () => {
    const { state, userCommitted, userRevealed } = pool
    if (state === 'open' && !userCommitted) {
      return (
        <button className="btn-primary btn-full" onClick={e => { e.stopPropagation(); navigate(`/pools/${pool.id}`) }}>
          Seal My Prediction →
        </button>
      )
    }
    if (state === 'open' && userCommitted) {
      return (
        <button className="btn-ghost btn-full" onClick={e => { e.stopPropagation(); navigate(`/pools/${pool.id}`) }}>
          Change Prediction
        </button>
      )
    }
    if (state === 'reveal' && userCommitted && !userRevealed) {
      return (
        <button className="btn-primary btn-full" onClick={e => { e.stopPropagation(); navigate(`/pools/${pool.id}`) }}>
          Reveal Now →
        </button>
      )
    }
    if (state === 'settled') {
      return (
        <button className="btn-ghost btn-full" onClick={e => { e.stopPropagation(); navigate(`/pools/${pool.id}/results`) }}>
          View Results
        </button>
      )
    }
    return (
      <button className="btn-primary btn-full" onClick={e => { e.stopPropagation(); navigate(`/pools/${pool.id}`) }}>
        Connect to Participate
      </button>
    )
  }

  return (
    <div
      className="card-dark"
      onClick={() => navigate(`/pools/${pool.id}`)}
      style={{
        padding: 0, cursor: 'pointer', overflow: 'hidden',
        transition: 'background 0.15s',
      }}
      onMouseEnter={e => e.currentTarget.style.background = 'rgba(255,255,255,0.02)'}
      onMouseLeave={e => e.currentTarget.style.background = 'var(--carbon)'}
    >
      {/* Header row */}
      <div style={{
        background: 'var(--ash)', padding: '10px 16px',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 16 }}>{pool.assetIcon}</span>
          <span className="text-label" style={{ color: 'var(--polar-white)' }}>
            {pool.asset} / USD · {pool.expiry}
          </span>
        </div>
        {stateBadge}
      </div>

      {/* Body */}
      <div style={{ padding: 16 }}>
        <p className="text-data-sm" style={{ marginBottom: 16, color: 'var(--polar-white)', lineHeight: 1.3 }}>
          {pool.question}
        </p>

        {/* Stats row */}
        <div style={{ display: 'flex', gap: 24, marginBottom: 20 }}>
          <div>
            <p className="text-label-sm c-stone" style={{ marginBottom: 4 }}>PRIZE POOL</p>
            <span className="font-mono" style={{ fontSize: 22, fontWeight: 500, color: 'var(--polar-white)' }}>
              {pool.prizePool.toLocaleString()}
            </span>
            <span className="text-caption c-stone" style={{ marginLeft: 4 }}>dUSDC</span>
          </div>
          <div>
            <p className="text-label-sm c-stone" style={{ marginBottom: 4 }}>FORECASTERS</p>
            <span className="font-mono" style={{ fontSize: 22, fontWeight: 500, color: 'var(--polar-white)' }}>
              {pool.participants.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Countdown */}
        <div style={{ marginBottom: 16 }}>
          <CountdownTimer deadline={deadlineForCountdown} label={countdownLabel} />
        </div>

        {/* User status */}
        {pool.userCommitted && (
          <p className="text-caption" style={{ marginBottom: 12, color: pool.userRevealed ? 'var(--success)' : 'var(--success)' }}>
            {pool.userRevealed ? '✓ Revealed' : '● You committed'}
          </p>
        )}

        {/* Action */}
        {renderActionButton()}
      </div>
    </div>
  )
}
