# APEX Protocol

**Precision forecasting on Sui — built on DeepBook Predict.**

APEX is a skill-based forecasting platform where users commit sealed price predictions, reveal them after a deadline, and earn weighted prizes based on accuracy, timing, and conviction. Accuracy compounds into a permanent on-chain reputation score called the Forecaster Reputation Score (FRS).

Built for the **Sui Overflow 2026 Hackathon** — DeepBook Predict track.

---

## How It Works

1. A forecasting pool opens for an asset expiry (e.g. BTC at a given date)
2. Users commit a sealed prediction: `keccak256(price || salt)` + dUSDC stake
3. Commit deadline passes → reveal phase opens
4. Users reveal their prediction; the contract verifies the hash and releases their stake
5. The released stake is used to mint a DeepBook Predict range position
6. Reveal deadline passes → oracle settles → prizes distributed by composite score
7. Each participant's FRS updates based on accuracy achieved

Prize share = `stake × accuracy_score × time_bonus × conviction_bonus`

---

## Repository Structure

```
Apex/
├── contracts/
│   └── apex/                        # Single Move package — all smart contracts
│       ├── Move.toml                # Package manifest and dependencies
│       ├── sources/
│       │   ├── math.move            # Fixed-point sqrt (Newton-Raphson, OZ algorithm)
│       │   ├── bridge.move          # SVI volatility model → range params. Pure computation, no state.
│       │   ├── scorer.move          # Accuracy, time bonus, conviction scoring. Pure computation.
│       │   ├── reputation.move      # Forecaster Reputation Score (FRS) — owned objects per wallet
│       │   └── pool.move            # Pool lifecycle state machine — custodian of prize escrow
│       └── tests/
│           ├── bridge_tests.move    # sqrt, snap_to_grid, SVI ATM IV, compute_delta tests
│           ├── scorer_tests.move    # Scoring function tests against Appendix A worked example
│           └── pool_tests.move      # Pool lifecycle integration tests
│
├── docs/
│   ├── apex_architecture.md         # Full system spec: structs, entry functions, PTB flows, security model
│   └── deepbook_predict_interface.md# DeepBook Predict function signatures, structs, events — ground truth
│
├── notes.md                         # Research notes: analog projects, FRS explained, design research
├── prompt.txt                       # Detailed frontend design prompt (GTE design system applied to APEX)
├── CLAUDE.md                        # AI assistant context and build instructions
└── README.md                        # This file
```

---

## Smart Contract Modules

### `math.move` — `apex::apex_math`
Fixed-point square root using Newton-Raphson on u256 (algorithm sourced from OpenZeppelin Contracts for Sui). Input and output are `u64` values scaled by `1e9`. Used by `bridge.move` for SVI implied volatility calculations.

### `bridge.move` — `apex::bridge`
Pure computation module — no shared objects, no entry functions, no on-chain state.

- `svi_atm_iv(svi: &SVIParams): u64` — computes ATM implied volatility from raw SVI parameters
- `compute_delta(atm_iv, t_secs, v, k): u64` — computes strike width from volatility and time
- `snap_to_grid(v, delta, min, tick, max): RangeParams` — floors/ceils to valid DeepBook strike slots
- `build_range_params(oracle, config, v, clock): RangeParams` — convenience combining all three

Also defines `PoolConfig` — the shared admin-controlled configuration object.

### `scorer.move` — `apex::scorer`
Pure computation module — all functions are stateless.

- `acc_score(prediction, oracle_result, epsilon_bps): u64` — accuracy within epsilon band, 0–1e9 scaled
- `time_bonus(t_commit, t_open, t_cutoff): u64` — 1.0×–2.5× based on how early commitment was made
- `conviction_bonus(recommitted: bool): u64` — 1.5× for holding, 1.0× for changing prediction
- `composite_weight(stake, acc, time, conviction): u128` — combined prize weight

### `reputation.move` — `apex::reputation`
Manages Forecaster Reputation Score objects. Each `FRS` is an owned object transferred to the participant's wallet.

Tracks: pool count, lifetime accuracy (bps), current streak, best streak, and tier (Observer → Analyst → Expert → Apex). `append_settlement` is `public(package)` — only callable by `apex::pool`.

### `pool.move` — `apex::apex_pool`
The core state machine. Holds the prize escrow (`Balance<DUSDC>`) and coordinates the full pool lifecycle.

States: `Open → Closed → Reveal → Locked → Settled → Scored → Distributed`

Key functions:
- `commit` — stakes dUSDC and records sealed hash
- `recommit` — updates hash (resets time bonus to current time)
- `release_for_reveal` — `public fun` (not entry) verifies hash and returns `Coin<DUSDC>` for PTB chaining
- `record_range_key` — records the DeepBook range position after reveal PTB
- `close_pool` / `lock_pool` — permissionless state transitions after deadlines
- `mark_settled` / `resolve` / `distribute` — keeper-gated settlement and prize distribution
- `update_participant_frs` — updates participant's FRS after distribution

---

## Dependencies

| Package | Source |
|---------|--------|
| `deepbook_predict` | MystenLabs/deepbookv3 @ `predict-testnet-4-16` |
| `dusdc` | MystenLabs/deepbookv3 @ `predict-testnet-4-16` |

Dependencies are resolved automatically by `sui move build` and cached in `~/.move/`.

---

## Building and Testing

```bash
cd contracts/apex

# Build
sui move build

# Run all tests (33 tests)
sui move test
```

Expected output: `Test result: OK. Total tests: 33; passed: 33; failed: 0`

---

## Network

| Parameter | Value |
|-----------|-------|
| Network | Sui Testnet |
| DeepBook Predict package | `0xf5ea2b37...` |
| Predict object | `0xc8736204...` |
| Quote asset | dUSDC |
| Oracle branch | `predict-testnet-4-16` |

---

## FRS Tier Thresholds

| Tier | Pools Required | Lifetime Accuracy |
|------|---------------|-------------------|
| Observer | any | any |
| Analyst | 10+ | ≥ 55% |
| Expert | 30+ | ≥ 65% |
| Apex | 75+ | ≥ 75% |

---

## What APEX Is (and Is Not)

APEX is a **scoring rule tournament** (Chen & Pennock 2010), not a prediction market.

| | Prediction Market | APEX |
|--|--|--|
| Mechanism | AMM / order book | Sealed commit + reveal |
| How you win | Trading against others | Accuracy vs oracle |
| Identity | Anonymous | Permanent on-chain FRS |
| Score formula | Market price | `stake × accuracy × time × conviction` |

APEX is an **on-chain forecaster credentialing system** with parimutuel prize distribution. Apex-tier FRS means sustained >75% accuracy across 75+ rounds — provable, permanent, composable.

---

## Roadmap (post-hackathon)

**Bayesian Truth Serum scoring** — add `crowd_median_estimate` to the commitment (sealed in hash). Score surprising accuracy — forecasters who deviate from the crowd *and are right* earn a calibration bonus. Reference: Prelec 2004.

**FRS composability** — use FRS tier as collateral signal in lending protocols. Apex-tier forecasters borrow against their credentialed accuracy to take larger stakes without posting full dUSDC. The forecasting flywheel: accurate → higher FRS → more capital-efficient → more pools → higher FRS.

**FRS as DAO voting weight** — governance proposals weighted by forecaster tier. Analysts and Experts have more signal about market direction; their governance votes are proportionally more influential.

---

## License

MIT
