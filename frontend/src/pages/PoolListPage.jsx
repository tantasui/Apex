import { useState, useEffect } from 'react'
import PoolCard from '../components/PoolCard'
import { fetchPools } from '../api/client'

const FILTERS = ['all', 'open', 'reveal', 'settled']
const FILTER_LABELS = { all: 'All', open: 'Open', reveal: 'Reveal Phase', settled: 'Settled' }

export default function PoolListPage() {
  const [activeFilter, setActiveFilter] = useState('all')
  const [pools, setPools]   = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError]   = useState(null)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    const stateParam = activeFilter === 'all' ? undefined : activeFilter
    fetchPools({ state: stateParam })
      .then(data => { if (!cancelled) { setPools(data); setLoading(false) } })
      .catch(err => { if (!cancelled) { setError(err.message); setLoading(false) } })
    return () => { cancelled = true }
  }, [activeFilter])

  return (
    <div className="page-wrapper">
      <div className="container" style={{ padding: '40px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 32 }}>
          <div>
            <h1 className="text-heading" style={{ color: 'var(--polar-white)', marginBottom: 4 }}>Open Pools</h1>
            <p className="text-body-sm c-stone">Browse all active forecasting pools. No wallet required to explore.</p>
          </div>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {FILTERS.map(f => (
              <button
                key={f}
                className={`filter-pill ${activeFilter === f ? 'active' : ''}`}
                onClick={() => setActiveFilter(f)}
              >
                {FILTER_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        {loading && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="text-body c-stone">Loading pools…</p>
          </div>
        )}

        {error && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="text-body c-stone" style={{ marginBottom: 8 }}>Could not reach API.</p>
            <p className="text-body-sm c-stone">{error}</p>
          </div>
        )}

        {!loading && !error && pools.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))',
            gap: 16,
          }}>
            {pools.map(pool => (
              <PoolCard key={pool.id} pool={pool} />
            ))}
          </div>
        )}

        {!loading && !error && pools.length === 0 && (
          <div style={{ textAlign: 'center', padding: '80px 0' }}>
            <p className="text-body c-stone" style={{ marginBottom: 8 }}>No pools found.</p>
            <p className="text-body-sm c-stone">New pools open when the keeper creates them on-chain.</p>
            {activeFilter !== 'all' && (
              <button className="btn-ghost btn-sm" style={{ marginTop: 20 }} onClick={() => setActiveFilter('all')}>
                Clear Filter
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
