import { useState, useEffect, useCallback } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { useCurrentAccount, useSignAndExecuteTransaction, useSuiClient } from '@mysten/dapp-kit'
import CountdownTimer from '../components/CountdownTimer'
import TierBadge from '../components/TierBadge'
import { useToast } from '../components/Toast'
import { fetchPool } from '../api/client'
import {
  buildCommitTx, buildRevealTx,
  saveCommit, loadCommit, clearCommit,
  usdToOracle, oracleToUsd, DUSDC_TYPE,
} from '../api/transactions'

export default function PoolDetailPage() {
  const { id }          = useParams()
  const navigate        = useNavigate()
  const { addToast }    = useToast()
  const account         = useCurrentAccount()
  const { mutateAsync: signAndExecute } = useSignAndExecuteTransaction()

  const [pool,        setPool]        = useState(null)
  const [loading,     setLoading]     = useState(true)
  const [commit,      setCommit]      = useState(null)  // loaded from localStorage
  const [scoringOpen, setScoringOpen] = useState(false)

  const loadPool = useCallback(() => {
    setLoading(true)
    fetchPool(id)
      .then(p => { setPool(p); setLoading(false) })
      .catch(() => { setLoading(false) })
  }, [id])

  useEffect(() => {
    loadPool()
    setCommit(loadCommit(id))
  }, [id, loadPool])

  if (loading) return <LoadingState />
  if (!pool)   return <ErrorState onBack={() => navigate('/pools')} />

  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 32, paddingBottom: 60 }}>
        <p className="text-label c-stone" style={{ marginBottom: 20 }}>
          <Link to="/pools" style={{ color: 'var(--stone-grey)' }}>Pools</Link>
          <span style={{ margin: '0 8px' }}>/</span>
          <span style={{ color: 'var(--polar-white)' }}>{pool.asset} · {pool.expiry}</span>
        </p>

        <div className="pool-detail-grid">
          {/* ── Left column ─────────────────────────────────── */}
          <div>
            <h1 className="text-heading" style={{ color: 'var(--polar-white)', marginBottom: 12 }}>
              BTC Price Prediction Pool
            </h1>

            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', marginBottom: 28 }}>
              {[
                { label: 'Oracle Expiry', value: pool.expiry },
                { label: 'Entry Fee',     value: pool._raw.entry_fee_amount === '0' ? 'Free' : `${parseInt(pool._raw.entry_fee_amount) / 1e6} dUSDC` },
                { label: 'Pool ID',       value: pool.id.slice(0, 10) + '…' },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className="text-label-sm c-stone" style={{ marginBottom: 3 }}>{label}</p>
                  <p className="text-data-sm" style={{ color: 'var(--polar-white)' }}>{value}</p>
                </div>
              ))}
            </div>

            {/* Deadlines */}
            <div className="card-ash" style={{ padding: '20px 24px', marginBottom: 24, display: 'flex', gap: 0 }}>
              <div style={{ flex: 1, paddingRight: 24 }}>
                <CountdownTimer
                  deadline={pool.commitDeadline}
                  label={pool.state === 'open' ? 'COMMIT CLOSES' : 'COMMIT CLOSED'}
                  largeSize
                />
              </div>
              <div style={{ width: 1, background: 'rgba(255,255,255,0.08)' }} />
              <div style={{ flex: 1, paddingLeft: 24 }}>
                <CountdownTimer
                  deadline={pool.revealDeadline}
                  label="REVEAL CLOSES"
                  largeSize
                  urgentColor={pool.state === 'reveal'}
                />
              </div>
            </div>

            {/* Stats 2×2 */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginBottom: 24 }}>
              {[
                { label: 'PRIZE POOL',    value: `${pool.prizePool.toLocaleString()} dUSDC` },
                { label: 'PARTICIPANTS',  value: pool.participants.toLocaleString() },
                { label: 'YOUR STATUS',   value: commit ? '● Committed' : '—', highlight: !!commit },
                { label: 'STATE',         value: pool.state.toUpperCase() },
              ].map(({ label, value, highlight }) => (
                <div key={label} className="card-dark" style={{ padding: '14px 16px' }}>
                  <p className="text-label-sm c-stone" style={{ marginBottom: 8 }}>{label}</p>
                  <span className="text-data-md" style={{ color: highlight ? 'var(--turbo-orange)' : 'var(--polar-white)' }}>
                    {value}
                  </span>
                </div>
              ))}
            </div>

            {/* Scoring explainer */}
            <div className="card-dark" style={{ padding: '14px 16px', marginBottom: 24 }}>
              <button
                onClick={() => setScoringOpen(!scoringOpen)}
                style={{
                  width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  background: 'none', border: 'none', color: 'var(--stone-grey)', cursor: 'pointer',
                  fontFamily: 'var(--font-body)', fontSize: 14,
                }}
              >
                <span>How is the prize calculated?</span>
                <span style={{ color: 'var(--turbo-orange)', fontSize: 18 }}>{scoringOpen ? '−' : '+'}</span>
              </button>
              {scoringOpen && (
                <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {[
                    { name: 'Accuracy score', desc: 'Within 15% of oracle result. Closer = higher score.' },
                    { name: 'Time bonus',     desc: 'Earlier commit = up to 2.5× multiplier.' },
                    { name: 'Conviction',     desc: 'Hold your first prediction = 1.5×.' },
                  ].map(({ name, desc }) => (
                    <div key={name}>
                      <p className="text-body-sm" style={{ color: 'var(--polar-white)', marginBottom: 2 }}>{name}</p>
                      <p className="text-caption c-stone">{desc}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* ── Right column — Action panel ──────────────────── */}
          <div className="sticky-panel">
            <ActionPanel
              pool={pool}
              account={account}
              commit={commit}
              setCommit={setCommit}
              signAndExecute={signAndExecute}
              addToast={addToast}
              onPoolRefresh={loadPool}
            />
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Action panel ─────────────────────────────────────────────────────────────

function ActionPanel({ pool, account, commit, setCommit, signAndExecute, addToast, onPoolRefresh }) {
  if (!account) {
    return (
      <div className="card-ash" style={{ padding: 24, textAlign: 'center' }}>
        <p className="text-subhead" style={{ color: 'var(--polar-white)', marginBottom: 8 }}>Connect Wallet</p>
        <p className="text-body-sm c-stone" style={{ marginBottom: 20 }}>Connect your Sui wallet to participate in this pool.</p>
        <p className="text-caption c-stone">Use the Connect Wallet button in the nav bar.</p>
      </div>
    )
  }

  if (pool.state === 'settled' || pool.state === 'locked') {
    return <SettledPanel pool={pool} commit={commit} />
  }

  if (pool.state === 'reveal') {
    if (!commit) {
      return (
        <div className="card-ash" style={{ padding: 24, textAlign: 'center' }}>
          <p className="text-subhead" style={{ color: 'var(--polar-white)', marginBottom: 8 }}>Reveal Phase</p>
          <p className="text-body-sm c-stone">You did not commit during the commit phase.</p>
        </div>
      )
    }
    return (
      <RevealPanel
        pool={pool}
        commit={commit}
        signAndExecute={signAndExecute}
        addToast={addToast}
        onPoolRefresh={onPoolRefresh}
        clearCommit={() => { clearCommit(pool.id); setCommit(null) }}
      />
    )
  }

  // Open state
  if (commit) {
    return <CommittedPanel pool={pool} commit={commit} />
  }

  return (
    <CommitForm
      pool={pool}
      account={account}
      signAndExecute={signAndExecute}
      addToast={addToast}
      onSuccess={(newCommit) => setCommit(newCommit)}
    />
  )
}

// ─── Commit form ──────────────────────────────────────────────────────────────

function CommitForm({ pool, account, signAndExecute, addToast, onSuccess }) {
  const client = useSuiClient()
  const [priceInput,   setPriceInput]   = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const priceNum   = parseFloat(priceInput.replace(/[,$]/g, ''))
  const isValid    = !isNaN(priceNum) && priceNum > 0
  const entryFee   = parseInt(pool._raw.entry_fee_amount)
  const isFree     = entryFee === 0

  const handleCommit = async () => {
    if (!isValid) return
    setIsSubmitting(true)
    try {
      let dusdcCoinId = null
      if (!isFree) {
        const { data: coins } = await client.getCoins({ owner: account.address, coinType: DUSDC_TYPE })
        const coin = coins.find(c => parseInt(c.balance) >= entryFee)
        if (!coin) {
          addToast(`Insufficient dUSDC. Need ${entryFee / 1e6} dUSDC in wallet.`, 'error', 6000)
          return
        }
        dusdcCoinId = coin.coinObjectId
      }

      const { tx, priceOracle, saltHex } = buildCommitTx({
        poolId:         pool.id,
        priceUsd:       priceNum,
        entryFeeAmount: entryFee,
        dusdcCoinId,
      })

      await signAndExecute({ transaction: tx })

      const newCommit = { priceOracle: priceOracle.toString(), priceUsd: priceNum, saltHex }
      saveCommit(pool.id, newCommit)
      onSuccess(newCommit)
      addToast('Prediction sealed on-chain. ✓', 'success', 5000)
    } catch (err) {
      console.error('commit error', err)
      addToast(err?.message?.slice(0, 120) || 'Transaction failed', 'error', 6000)
    } finally {
      setIsSubmitting(false)
    }
  }

  // Estimated time bonus: earlier = higher
  const now      = Date.now()
  const t_open   = pool._raw.start_time_ms
  const t_cutoff = pool._raw.commit_deadline_ms
  const T        = t_cutoff > t_open ? (t_cutoff - now) / (t_cutoff - t_open) : 0
  const bonus    = Math.min(2.5, 1 + 1.5 * T * T).toFixed(2)

  return (
    <div className="card-ash" style={{ padding: 24 }}>
      <p className="text-subhead" style={{ color: 'var(--polar-white)', marginBottom: 20 }}>Your Prediction</p>

      <div style={{ marginBottom: 20 }}>
        <p className="text-label-sm c-stone" style={{ marginBottom: 8 }}>BTC PRICE PREDICTION (USD)</p>
        <input
          className="input-dark"
          type="text"
          inputMode="decimal"
          placeholder="e.g. 65000"
          value={priceInput}
          onChange={e => setPriceInput(e.target.value)}
        />
        {isValid && (
          <p className="text-caption c-stone" style={{ marginTop: 6 }}>
            Oracle value: <span style={{ color: 'var(--polar-white)' }}>{usdToOracle(priceNum).toLocaleString()}</span>
          </p>
        )}
      </div>

      <div style={{ marginBottom: 20, padding: 14, background: 'var(--carbon)', boxShadow: 'var(--inset-shadow)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="text-body-sm c-stone">Entry Fee</span>
          <span className="text-data-sm" style={{ color: 'var(--polar-white)' }}>
            {isFree ? 'Free' : `${entryFee / 1e6} dUSDC`}
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
          <span className="text-body-sm c-stone">Time Bonus (if committed now)</span>
          <span className="text-data-sm" style={{ color: 'var(--turbo-orange)' }}>{bonus}×</span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <span className="text-body-sm c-stone">Conviction Bonus</span>
          <span className="text-data-sm" style={{ color: 'var(--polar-white)' }}>1.5× (first commit)</span>
        </div>
      </div>

      <div className="card-dark" style={{ padding: 14, marginBottom: 20 }}>
        <p className="text-caption" style={{ color: 'var(--warning)', marginBottom: 6 }}>
          ⚠ Your prediction is sealed with a cryptographic hash.
        </p>
        <p className="text-caption c-stone">
          The price and salt are saved in your browser. You must reveal from this device or export the commitment file.
        </p>
      </div>

      <button
        className="btn-primary btn-full"
        onClick={handleCommit}
        disabled={!isValid || isSubmitting}
        style={{ padding: '14px', fontSize: 16, opacity: isValid && !isSubmitting ? 1 : 0.4 }}
      >
        {isSubmitting
          ? <><span className="spinner" style={{ borderTopColor: 'var(--midnight-ink)' }} /> Sealing...</>
          : 'Seal My Prediction →'}
      </button>
    </div>
  )
}

// ─── Committed (waiting for reveal phase) ─────────────────────────────────────

function CommittedPanel({ pool, commit }) {
  return (
    <div className="card-ash" style={{ padding: 24 }}>
      <div style={{ textAlign: 'center', padding: '20px 0' }}>
        <CheckmarkAnim />
        <p className="text-subhead" style={{ color: 'var(--polar-white)', marginTop: 16, marginBottom: 8 }}>
          Prediction sealed.
        </p>
        <p className="text-body-sm c-stone" style={{ marginBottom: 20 }}>
          Your BTC prediction of <span style={{ color: 'var(--polar-white)' }}>${Number(commit.priceUsd).toLocaleString()}</span> is committed on-chain.
        </p>
        <div style={{ marginBottom: 20 }}>
          <CountdownTimer deadline={pool.commitDeadline} label="COMMIT CLOSES IN" largeSize />
        </div>
        <p className="text-caption c-stone">Reveal phase opens when commit deadline passes.</p>
      </div>
    </div>
  )
}

// ─── Reveal form ──────────────────────────────────────────────────────────────

function RevealPanel({ pool, commit, signAndExecute, addToast, onPoolRefresh, clearCommit }) {
  const [isRevealing,  setIsRevealing]  = useState(false)
  const [revealed,     setRevealed]     = useState(false)
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [crowdInput,   setCrowdInput]   = useState('')

  // Default crowd median to the user's own prediction
  const crowdNum = showAdvanced
    ? parseFloat(crowdInput.replace(/[,$]/g, ''))
    : Number(commit.priceUsd)

  const handleReveal = async () => {
    setIsRevealing(true)
    try {
      const tx = buildRevealTx({
        poolId:           pool.id,
        priceOracle:      commit.priceOracle,
        saltHex:          commit.saltHex,
        crowdMedianUsd:   crowdNum,
        poolOnChainState: pool._raw.state,
        nowMs:            Date.now(),
        commitDeadlineMs: pool._raw.commit_deadline_ms,
      })

      await signAndExecute({ transaction: tx })

      setRevealed(true)
      addToast('Prediction revealed on-chain. ✓', 'success', 5000)
      onPoolRefresh()
    } catch (err) {
      console.error('reveal error', err)
      addToast(err?.message?.slice(0, 120) || 'Reveal failed', 'error', 6000)
    } finally {
      setIsRevealing(false)
    }
  }

  if (revealed) {
    return (
      <div className="card-ash" style={{ padding: 24, textAlign: 'center' }}>
        <CheckmarkAnim />
        <p className="text-subhead" style={{ color: 'var(--polar-white)', marginTop: 16, marginBottom: 8 }}>
          Prediction revealed.
        </p>
        <p className="text-body-sm c-stone">Waiting for oracle settlement and keeper resolution...</p>
      </div>
    )
  }

  return (
    <div className="card-ash" style={{ padding: 24 }}>
      <p className="text-subhead" style={{ color: 'var(--polar-white)', marginBottom: 8 }}>Time to Reveal</p>
      <div style={{ marginBottom: 20 }}>
        <CountdownTimer deadline={pool.revealDeadline} label="REVEAL CLOSES IN" largeSize urgentColor />
      </div>

      <div className="card-dark" style={{ padding: 14, marginBottom: 20 }}>
        <p className="text-label-sm c-stone" style={{ marginBottom: 6 }}>YOUR SEALED PREDICTION</p>
        <p className="text-data-md" style={{ color: 'var(--polar-white)' }}>
          BTC at ${Number(commit.priceUsd).toLocaleString()}
        </p>
      </div>

      <div style={{ marginBottom: 20 }}>
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0,
            display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <span className="text-caption c-stone">Crowd median estimate</span>
          <span style={{ color: 'var(--stone-grey)', fontSize: 12 }}>{showAdvanced ? '▲' : '▼'}</span>
        </button>
        {showAdvanced ? (
          <div style={{ marginTop: 10 }}>
            <input
              className="input-dark"
              type="text"
              inputMode="decimal"
              placeholder={`Default: ${Number(commit.priceUsd).toLocaleString()}`}
              value={crowdInput}
              onChange={e => setCrowdInput(e.target.value)}
            />
            <p className="text-caption c-stone" style={{ marginTop: 6 }}>
              Your best guess at the median prediction across all participants.
            </p>
          </div>
        ) : (
          <p className="text-caption c-stone" style={{ marginTop: 4 }}>
            Defaults to your own prediction. Tap to override.
          </p>
        )}
      </div>

      <button
        className="btn-primary btn-full"
        onClick={handleReveal}
        disabled={!isValid || isRevealing}
        style={{ padding: '14px', marginBottom: 12, opacity: isValid && !isRevealing ? 1 : 0.4 }}
      >
        {isRevealing
          ? <><span className="spinner" style={{ borderTopColor: 'var(--midnight-ink)' }} /> Revealing...</>
          : 'Reveal Prediction →'}
      </button>
      <p className="text-caption c-stone" style={{ lineHeight: 1.6 }}>
        Verifies your sealed hash on-chain and records your prediction.
      </p>
    </div>
  )
}

// ─── Settled / locked panel ───────────────────────────────────────────────────

function SettledPanel({ pool, commit }) {
  const results = pool._raw.oracle_results
  const settled = results && results.length > 0
  const result  = settled ? oracleToUsd(results[0]) : null

  return (
    <div className="card-ash" style={{ padding: 24 }}>
      <p className="text-subhead" style={{ marginBottom: 20 }}>
        {pool.state === 'locked' ? 'Pool Locked' : 'Pool Settled'}
      </p>
      {settled ? (
        <div style={{ marginBottom: 20, padding: 16, background: 'var(--carbon)', boxShadow: 'var(--inset-shadow)' }}>
          <p className="text-label-sm c-stone" style={{ marginBottom: 8 }}>ORACLE RESULT</p>
          <p className="text-data-xl" style={{ color: 'var(--polar-white)' }}>
            ${result?.toLocaleString(undefined, { maximumFractionDigits: 2 })}
          </p>
        </div>
      ) : (
        <p className="text-body-sm c-stone" style={{ marginBottom: 20 }}>
          Awaiting oracle settlement and keeper resolution.
        </p>
      )}
      {commit && (
        <div className="card-dark" style={{ padding: 14 }}>
          <p className="text-label-sm c-stone" style={{ marginBottom: 8 }}>YOUR PREDICTION</p>
          <p className="text-data-sm" style={{ color: 'var(--polar-white)' }}>
            ${Number(commit.priceUsd).toLocaleString()}
          </p>
        </div>
      )}
    </div>
  )
}

// ─── Shared components ────────────────────────────────────────────────────────

function CheckmarkAnim() {
  return (
    <svg width="52" height="52" viewBox="0 0 52 52" style={{ margin: '0 auto' }}>
      <circle cx="26" cy="26" r="25" fill="none" stroke="var(--success)" strokeWidth="2" />
      <polyline
        points="14,26 22,34 38,18"
        fill="none" stroke="var(--success)" strokeWidth="2.5" strokeLinecap="square"
        strokeDasharray="32" strokeDashoffset="0"
        style={{ animation: 'drawCheck 0.4s ease-out both' }}
      />
      <style>{`@keyframes drawCheck { from { stroke-dashoffset: 32; } to { stroke-dashoffset: 0; } }`}</style>
    </svg>
  )
}

function LoadingState() {
  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
        <span className="spinner" />
        <p className="text-body-sm c-stone" style={{ marginTop: 16 }}>Loading pool...</p>
      </div>
    </div>
  )
}

function ErrorState({ onBack }) {
  return (
    <div className="page-wrapper">
      <div className="container" style={{ paddingTop: 80, textAlign: 'center' }}>
        <p className="text-subhead c-stone" style={{ marginBottom: 16 }}>Pool not found</p>
        <button className="btn-ghost" onClick={onBack}>← Back to pools</button>
      </div>
    </div>
  )
}
