const BASE = 'https://aukxeqf50qil73ph9p68hkl9.185.252.234.223.sslip.io/api/v1'

async function apiFetch(path) {
  const res = await fetch(`${BASE}${path}`)
  if (!res.ok) {
    const text = await res.text().catch(() => res.statusText)
    throw new Error(`API ${res.status}: ${text}`)
  }
  return res.json()
}

const DUSDC_SCALE = 1_000_000  // 6 decimals

function microToHuman(raw) {
  return parseInt(raw || 0) / DUSDC_SCALE
}

function mapState(s) {
  switch (s) {
    case 'Open':        return 'open'
    case 'Closed':      return 'reveal'
    case 'Locked':
    case 'Scored':      return 'locked'
    case 'Distributed': return 'settled'
    default:            return 'open'
  }
}

function formatExpiry(ms) {
  if (!ms) return 'TBD'
  return new Date(ms).toLocaleDateString('en-US', {
    day: '2-digit', month: 'short', year: 'numeric'
  }).toUpperCase()
}

export function poolFromApi(p) {
  const legCount = p.leg_count ?? 1
  const prizePool = Math.round(microToHuman(p.prize_pool))
  const entryFee  = Math.round(microToHuman(p.entry_fee_amount))
  const shortId   = p.pool_id.slice(0, 10) + '…'

  return {
    id:             p.pool_id,
    asset:          legCount > 1 ? `${legCount}-LEG PARLAY` : 'APX POOL',
    assetIcon:      legCount > 1 ? '⊕' : '◈',
    question:       `${legCount}-leg forecasting pool / ID ${shortId}`,
    state:          mapState(p.state),
    prizePool,
    participants:   p.participant_count ?? 0,
    expiry:         formatExpiry(p.oracle_expiry_ms),
    commitDeadline: new Date(p.commit_deadline_ms),
    revealDeadline: new Date(p.reveal_deadline_ms),
    minStake:       entryFee,
    oracleResult:   p.oracle_results ?? null,
    userCommitted:  false,
    userRevealed:   false,
    userPrediction: null,
    userStake:      null,
    _raw:           p,
  }
}

export async function fetchPools({ state } = {}) {
  const q = state ? `?state=${state}` : ''
  const data = await apiFetch(`/pools${q}`)
  return (data.pools ?? []).map(poolFromApi)
}

export async function fetchPool(id) {
  const data = await apiFetch(`/pools/${id}`)
  return poolFromApi(data)
}

export async function fetchLeaderboard({ period = 'all' } = {}) {
  return apiFetch(`/leaderboard?period=${period}`)
}

export async function fetchFrsProfile(address) {
  return apiFetch(`/users/${address}/frs`)
}

export async function fetchAccuracyHistory(address) {
  return apiFetch(`/users/${address}/accuracy-history`)
}

export async function fetchUserPoolHistory(address) {
  return apiFetch(`/users/${address}/pools`)
}

export async function fetchHeroStats() {
  return apiFetch('/stats/hero')
}

export async function fetchUserPoolStatus(poolId, address) {
  return apiFetch(`/pools/${poolId}/users/${address}`)
}

export async function fetchPoolResults(id) {
  return apiFetch(`/pools/${id}/results`)
}

export function bpsToPercent(bps) {
  return (bps / 100).toFixed(2)
}

export function tierLabel(tier) {
  switch (tier) {
    case 1:  return 'analyst'
    case 2:  return 'expert'
    case 3:  return 'apex'
    default: return 'observer'
  }
}
