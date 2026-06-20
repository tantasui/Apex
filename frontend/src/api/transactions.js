import { Transaction } from '@mysten/sui/transactions'
import { bcs } from '@mysten/sui/bcs'
import { keccak_256 } from '@noble/hashes/sha3.js'

const APEX_PKG   = '0x1de97da022dcc04e022cc3733c8a30ea39fce515b92832359de0b045a47f99c4'
export const DUSDC_TYPE = '0xe95040085976bfd54a1a07225cd46c8a2b4e8e2b6732f140a0fc49850ba73e1a::dusdc::DUSDC'
const CLOCK      = '0x6'

// Oracle stores price as USD * 1_000_000_000 (9-decimal fixed-point)
const PRICE_SCALE = 1_000_000_000n

export function usdToOracle(priceUsd) {
  // priceUsd is a JS number like 65720.50 → 65720500000000n
  return BigInt(Math.round(Number(priceUsd) * 1e9))
}

export function oracleToUsd(oraclePrice) {
  return Number(BigInt(oraclePrice)) / 1e9
}

// Commit hash: keccak256( bcs::to_bytes(vector<u64>[price]) || salt )
// Mirrors the Move contract: std::bcs::to_bytes(&predicted_prices) ++ salt
export function computeCommitHash(priceOracleUnits, saltBytes) {
  const pricesVec = bcs.vector(bcs.u64()).serialize([priceOracleUnits]).toBytes()
  const preimage  = new Uint8Array(pricesVec.length + saltBytes.length)
  preimage.set(pricesVec, 0)
  preimage.set(saltBytes, pricesVec.length)
  return keccak_256(preimage)
}

export function randomSalt() {
  return crypto.getRandomValues(new Uint8Array(32))
}

export function saltToHex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')
}

export function hexToBytes(hex) {
  const result = new Uint8Array(hex.length / 2)
  for (let i = 0; i < result.length; i++) {
    result[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }
  return result
}

// ─── Commit ──────────────────────────────────────────────────────────────────

// Returns { tx, priceOracle (BigInt), saltHex }
// For 0-fee pools: creates coin::zero<DUSDC>()
// For fee pools: splits from dusdcCoinId (caller must provide a coin object ID)
export function buildCommitTx({ poolId, priceUsd, entryFeeAmount, dusdcCoinId = null }) {
  const priceOracle = usdToOracle(priceUsd)
  const salt        = randomSalt()
  const hash        = computeCommitHash(priceOracle, salt)
  const saltHex     = saltToHex(salt)

  const tx = new Transaction()

  let feeCoin
  if (entryFeeAmount === 0 || entryFeeAmount === '0') {
    feeCoin = tx.moveCall({
      target:         '0x2::coin::zero',
      typeArguments:  [DUSDC_TYPE],
    })
  } else {
    if (!dusdcCoinId) throw new Error('dusdcCoinId required for non-zero entry fee')
    ;[feeCoin] = tx.splitCoins(tx.object(dusdcCoinId), [tx.pure.u64(BigInt(entryFeeAmount))])
  }

  tx.moveCall({
    target: `${APEX_PKG}::apex_pool::commit`,
    arguments: [
      tx.object(poolId),
      feeCoin,
      tx.pure(bcs.vector(bcs.u8()).serialize(Array.from(hash))),
      tx.object(CLOCK),
    ],
  })

  return { tx, priceOracle, saltHex }
}

// ─── Close pool (permissionless, after commit_deadline) ───────────────────────

export function buildClosePoolTx(poolId) {
  const tx = new Transaction()
  tx.moveCall({
    target:    `${APEX_PKG}::apex_pool::close_pool`,
    arguments: [tx.object(poolId), tx.object(CLOCK)],
  })
  return tx
}

// ─── Reveal ──────────────────────────────────────────────────────────────────

// poolOnChainState: 'Open' or 'Closed' (raw value from API before mapping)
// If 'Open' and past commit_deadline, prepends close_pool call
export function buildRevealTx({ poolId, priceOracle, saltHex, crowdMedianUsd, poolOnChainState, nowMs, commitDeadlineMs }) {
  const saltBytes   = hexToBytes(saltHex)
  const priceU64    = BigInt(priceOracle)
  const crowdOracle = usdToOracle(crowdMedianUsd)

  const tx = new Transaction()

  // If pool is still Open on-chain but deadline passed, close it first in this PTB
  const needsClose = poolOnChainState === 'Open' && nowMs > commitDeadlineMs
  if (needsClose) {
    tx.moveCall({
      target:    `${APEX_PKG}::apex_pool::close_pool`,
      arguments: [tx.object(poolId), tx.object(CLOCK)],
    })
  }

  tx.moveCall({
    target: `${APEX_PKG}::apex_pool::reveal`,
    arguments: [
      tx.object(poolId),
      tx.pure(bcs.vector(bcs.u64()).serialize([priceU64])),
      tx.pure(bcs.vector(bcs.u8()).serialize(Array.from(saltBytes))),
      tx.pure(bcs.u64().serialize(crowdOracle)),
      tx.object(CLOCK),
    ],
  })

  return tx
}

// ─── LocalStorage helpers ─────────────────────────────────────────────────────

const LS_KEY = id => `apex_commit_${id}`

export function saveCommit(poolId, { priceOracle, priceUsd, saltHex }) {
  localStorage.setItem(LS_KEY(poolId), JSON.stringify({
    priceOracle: priceOracle.toString(),
    priceUsd,
    saltHex,
    savedAt: Date.now(),
  }))
}

export function loadCommit(poolId) {
  try {
    const raw = localStorage.getItem(LS_KEY(poolId))
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearCommit(poolId) {
  localStorage.removeItem(LS_KEY(poolId))
}
