# APEX Protocol — Claude Code Context

## What this is
Sui Move smart contracts for APEX Protocol, a precision forecasting
primitive built on top of DeepBook Predict (predict-testnet-4-16).
Four Move packages. Build them in the order listed below.
Do not skip ahead. Do not start writing code before reading this file
and all files in /docs.

---

## Reference documents — read ALL of these before writing any code

- `docs/apex_architecture.md` — full system spec, all structs,
  entry functions, PTB flows, data flow, security model
- `docs/deepbook_predict_interface.md` — all DeepBook Predict
  Move function signatures, structs, events, and ownership rules.
  This is the ground truth. Every generated function must conform to it.

---

## Critical constraints — these are non-negotiable

1. `apex::bridge` is PURE COMPUTATION ONLY.
   It never calls `predict::mint_range`. It has no shared objects,
   no entry functions, no on-chain state. It only returns `RangeParams`.

2. `predict::mint_range` asserts `ctx.sender() == manager.owner()`.
   No APEX module is ever `ctx.sender()`. All mints are
   participant-signed PTBs. The bridge computes parameters only.

3. `predict::redeem_range` also asserts `ctx.sender() == manager.owner()`.
   There is NO `redeem_range_permissionless` in DeepBook Predict.
   Range redemptions are participant-signed. The keeper never calls
   any DeepBook redeem function.

4. The APEX prize pool (`prize_escrow`) is funded entirely by committed
   stakes. It has zero dependency on DeepBook payout amounts or timing.
   DeepBook payouts go directly to participant PredictManagers.
   APEX cannot intercept them and does not try to.

5. All SVI params use `FLOAT_SCALING = 1_000_000_000` (1e9).
   `rho` and `m` are `i64` (signed). All fixed-point math must
   preserve this scaling throughout every operation.

6. `release_for_reveal` must be `public fun`, NOT `entry fun`.
   Its return value `Coin<DUSDC>` must chain into CMD 2 of the
   reveal PTB. Entry functions cannot return values for PTB chaining.

7. `distribute` sends from `prize_escrow` only.
   It never touches any DeepBook balance or payout.

8. ATM implied volatility is NOT a readable field on `OracleSVI`.
   It must be derived from raw SVI params using:
   `implied_var = a + b * (-rho * m + sqrt(m^2 + sigma^2))`
   `ATM_IV = sqrt(implied_var)`
   Implement this in `apex::bridge::math.move`.

9. DeepBook oracle strike grids are discrete: `min_strike + N * tick_size`.
   `snap_to_grid` must floor/ceil to valid slots. If delta < tick_size,
   abort. If snapped bounds exceed max_strike, abort.

---

## Build order

Build strictly in this sequence. Each package must compile and
tests must pass before starting the next.

### 1. apex-bridge

Location: `contracts/apex-bridge/sources/`
Dependencies: none

**math.move** — internal helpers only, not public API:
- `sqrt_fp(x: u64): u64` — Newton-Raphson fixed-point square root
- `signed_mul(a: i64, b: i64): i64` — handles rho x m sign
- `i64_to_u64_checked(x: i64): u64` — aborts on negative

**bridge.move** — public API, pure computation, no state:
- `atm_iv(svi: &SVIParams): u64`
  Formula: `implied_var = a + b * (-rho*m + sqrt(m^2 + sigma^2))`
  then `ATM_IV = sqrt(implied_var)`
  All values FLOAT_SCALING 1e9. rho and m are i64.
- `compute_delta(atm_iv: u64, T_secs: u64, V: u64, k: u64): u64`
  Formula: `atm_iv * sqrt(T_secs / 31_536_000) * V * k / FLOAT_SCALING^2`
- `snap_to_grid(V, delta, min_strike, tick_size, max_strike): RangeParams`
  `lower = floor((V-delta-min_strike) / tick_size) * tick_size + min_strike`
  `upper = ceil((V+delta-min_strike) / tick_size) * tick_size + min_strike`
  Abort if `delta < tick_size`
  Abort if `lower < min_strike` or `upper > max_strike`
- `build_range_params(oracle: &OracleSVI, pool_config: &PoolConfig, V: u64, clock: &Clock): RangeParams`
  Convenience function — calls atm_iv + compute_delta + snap_to_grid

Return type:
```move
public struct RangeParams has drop {
    lower_snapped: u64,
    upper_snapped: u64,
    atm_iv: u64,
    delta: u64,
}
```

Tests to write in `contracts/apex-bridge/tests/`:
- `sqrt_fp` edge cases: 0, 1, perfect squares, large values
- `snap_to_grid` aborts when `delta < tick_size`
- `snap_to_grid` aborts when bounds exceed `max_strike`
- `atm_iv` with known SVI params verified against manual calculation

---

### 2. apex-scorer

Location: `contracts/apex-scorer/sources/scorer.move`
Dependencies: none
All functions are pure — no shared objects, no entry functions.

Functions:
- `acc_score(V: u64, R: u64, epsilon_bps: u64): u64`
  `error_bps = |V - R| * 10_000 / R`
  if `error_bps > epsilon_bps` return 0
  else `1e9 / (1e9 + 10 * error_bps * 100_000)`
  Returns 0-1_000_000_000
- `time_bonus(t_commit: u64, t_open: u64, t_cutoff: u64): u64`
  `T = (cutoff - commit) / (cutoff - open)` scaled to FLOAT_SCALING
  `bonus = 1e9 + 1.5e9 * T^2`
  Returns 1_000_000_000-2_500_000_000
- `conviction_bonus(recommitted: bool): u64`
  false -> 1_500_000_000, true -> 1_000_000_000
- `composite_weight(stake: u64, acc: u64, time: u64, conviction: u64): u128`
  `stake * acc * time * conviction / FLOAT_SCALING^3`
  Return type MUST be u128 to prevent overflow on large stakes.
- `score_pool(pool: &mut Pool, oracle_result: u64, config: &PoolConfig, clock: &Clock)`
  Called by `apex::pool::resolve`. Iterates commits and reveals.
  Writes ScoreRecord into pool.scores. Accumulates pool.total_weight.

Tests — use the worked example from the lightpaper Appendix A:
- Oracle result R = $103,200
- Alice: V=$103,150, commit at T=1.0, no recommit, stake=500
  Expected AccScore ~0.9952, TimeBonus=2.50, ConvictionBonus=1.5
  Expected composite weight ~1869.0
- Bob: V=$104,000, commit at T=0.5, recommitted, stake=500
  Expected AccScore ~0.9281, TimeBonus=1.375, ConvictionBonus=1.0
  Expected composite weight ~637.9
- Carol: V=$98,000, commit at T=0.05, no recommit, stake=500
  Expected AccScore ~0.6645, TimeBonus ~1.004, ConvictionBonus=1.5
  Expected composite weight ~499.9

---

### 3. apex-reputation

Location: `contracts/apex-reputation/sources/reputation.move`
Dependencies: none

Key rules:
- `FRS` has `key, store` — owned by participant wallet, not shared
- `WriteCap` has `key` — owned by `apex::pool` module, not shared
- `init_frs` creates and TRANSFERS the FRS to the participant address
- `read_frs` returns `FRSView` which has `copy, drop` — no UID
- `append_settlement` requires `&WriteCap` — only `apex::pool` can call it
- `recalculate_tier` is internal only

Tier thresholds:
- OBSERVER (0): any pool_count
- ANALYST (1): pool_count >= 10 AND lifetime_accuracy_bps >= 5500
- EXPERT  (2): pool_count >= 30 AND lifetime_accuracy_bps >= 6500
- APEX    (3): pool_count >= 75 AND lifetime_accuracy_bps >= 7500

---

### 4. apex-pool

Location: `contracts/apex-pool/sources/pool.move`
Dependencies: apex-bridge, apex-scorer, apex-reputation

This is the most complex module. Read ALL of docs/ again before starting.
Implement strictly in this order:

**Step A — Structs**
Pool, Commitment, RevealRecord, ScoreRecord, PoolConfig, KeeperCap,
PoolState enum. See docs/apex_architecture.md §3.1 for all fields.

**Step B — create_pool and commit**
Both are entry functions. commit merges stake Coin into prize_escrow.
Stores Commitment { hash, stake, commit_timestamp, recommitted: false }.

**Step C — release_for_reveal**
This is the most critical function in the entire protocol.
- MUST be `public fun`, NOT `entry fun`
- Verifies `keccak256(value || salt) == stored hash`
- Returns `Coin<DUSDC>` released from prize_escrow
- This return value chains directly into CMD 2 of the reveal PTB

**Step D — record_range_key**
Called as CMD 5 in reveal PTB. Stores RangeKey in pool.reveals[sender].
Entry function. Takes range_key, lower_snapped, upper_snapped.

**Step E — close_pool and lock_pool**
Both permissionless. close_pool: Open -> Closed after commit_deadline.
lock_pool: Reveal -> Locked after reveal_deadline. Forfeits non-revealer
stakes into pool.forfeited_pool.

**Step F — mark_settled, resolve, distribute**
All KeeperCap-gated.
- mark_settled: Locked -> Settled. No DeepBook calls whatsoever.
- resolve: calls apex::scorer::score_pool, transitions Settled -> Scored.
- distribute: sends weighted shares from prize_escrow to each participant,
  sends keeper tip, calls apex::reputation::append_settlement for each
  participant, transitions Scored -> Distributed.

---

## Verification step — run this after EACH module

After completing each module and before starting the next, run this prompt:

```
Check this implementation against docs/deepbook_predict_interface.md.
List every function that:
1. Calls a DeepBook Predict function with the wrong signature
2. Passes a module as ctx.sender() to any DeepBook function
3. Attempts to call predict::redeem_permissionless on a range position
4. Distributes from any source other than prize_escrow
Fix all findings before proceeding to the next module.
```

---

## Repository structure

```
apex-protocol/
├── CLAUDE.md                         <- this file
├── docs/
│   ├── apex_architecture.md
│   └── deepbook_predict_interface.md
└── contracts/
    ├── apex-bridge/
    │   ├── Move.toml
    │   ├── sources/
    │   │   ├── bridge.move
    │   │   └── math.move
    │   └── tests/
    │       └── bridge_tests.move
    ├── apex-scorer/
    │   ├── Move.toml
    │   ├── sources/
    │   │   └── scorer.move
    │   └── tests/
    │       └── scorer_tests.move
    ├── apex-reputation/
    │   ├── Move.toml
    │   └── sources/
    │       └── reputation.move
    └── apex-pool/
        ├── Move.toml
        ├── sources/
        │   └── pool.move
        └── tests/
            └── pool_tests.move
```

---

## DeepBook Predict package identifiers

```
Network:         Testnet
Package:         0xf5ea2b3749c65d6e56507cc35388719aadb28f9cab873696a2f8687f5c785138
Predict object:  0xc8736204d12f0a7277c86388a68bf8a194b0a14c5538ad13f22cbd8e2a38028a
Registry:        0x43af14fed5480c20ff77e2263d5f794c35b9fab7e2212903127062f4fe2a6e64
Quote asset:     0xe95040085976bfd54a1a07225cd46c8a2b4e8e2b6732f140a0fc49850ba73e1a::dusdc::DUSDC
PLP coin type:   0xf5ea2b3749c65d6e56507cc35388719aadb28f9cab873696a2f8687f5c785138::plp::PLP
Source branch:   predict-testnet-4-16
```