/// Pure computation layer — reads DeepBook oracle SVI params and returns
/// ATM implied vol + snapped range bounds. No shared objects, no transfers,
/// no on-chain state mutations here.
///
/// PoolConfig is defined here so pool.move can import it without circular deps.
module apex::bridge;

use sui::clock::Clock;
use deepbook_predict::oracle::{Self as oracle_mod, OracleSVI, SVIParams};
use deepbook_predict::i64::{Self as i64_lib, I64};
use apex::apex_math as math;

// === Constants ===

const FLOAT_SCALING:    u64 = 1_000_000_000;
const SECONDS_PER_YEAR: u64 = 31_536_000;

#[error]
const EDeltaTooSmall: vector<u8> = b"Delta is smaller than the oracle tick size";
#[error]
const EBoundsExceeded: vector<u8> = b"Snapped range exceeds oracle strike grid";
#[error]
const ENegativeVar: vector<u8> = b"SVI params yield negative implied variance";

// === Structs ===

/// Protocol configuration for a pool. Shared object created by pool admin.
public struct PoolConfig has key, store {
    id:                     UID,
    epsilon_bps:            u64,
    k_scaling:              u64,
    grace_period_ms:        u64,
    protocol_fee_bps:       u64,
    keeper_tip_bps:         u64,
    staleness_threshold_ms: u64,
    min_strike:             u64,
    tick_size:              u64,
    max_strike:             u64,
    admin_cap_id:           ID,
}

/// Ephemeral range bounds returned by snap_to_grid / build_range_params.
/// Dropped after the PTB completes — never stored on-chain.
public struct RangeParams has drop {
    lower_snapped: u64,
    upper_snapped: u64,
    atm_iv:        u64,
    delta:         u64,
}

// === PoolConfig constructor ===

public fun new_pool_config(
    epsilon_bps:            u64,
    k_scaling:              u64,
    grace_period_ms:        u64,
    protocol_fee_bps:       u64,
    keeper_tip_bps:         u64,
    staleness_threshold_ms: u64,
    min_strike:             u64,
    tick_size:              u64,
    max_strike:             u64,
    admin_cap_id:           ID,
    ctx:                    &mut TxContext,
): PoolConfig {
    PoolConfig {
        id: object::new(ctx),
        epsilon_bps,
        k_scaling,
        grace_period_ms,
        protocol_fee_bps,
        keeper_tip_bps,
        staleness_threshold_ms,
        min_strike,
        tick_size,
        max_strike,
        admin_cap_id,
    }
}

// === PoolConfig mutators ===

public fun set_epsilon_bps(cfg: &mut PoolConfig, v: u64)            { cfg.epsilon_bps = v }
public fun set_k_scaling(cfg: &mut PoolConfig, v: u64)              { cfg.k_scaling = v }
public fun set_grace_period_ms(cfg: &mut PoolConfig, v: u64)        { cfg.grace_period_ms = v }
public fun set_protocol_fee_bps(cfg: &mut PoolConfig, v: u64)       { cfg.protocol_fee_bps = v }
public fun set_keeper_tip_bps(cfg: &mut PoolConfig, v: u64)         { cfg.keeper_tip_bps = v }
public fun set_staleness_threshold_ms(cfg: &mut PoolConfig, v: u64) { cfg.staleness_threshold_ms = v }
public fun set_min_strike(cfg: &mut PoolConfig, v: u64)             { cfg.min_strike = v }
public fun set_tick_size(cfg: &mut PoolConfig, v: u64)              { cfg.tick_size = v }
public fun set_max_strike(cfg: &mut PoolConfig, v: u64)             { cfg.max_strike = v }

// === PoolConfig accessors ===

public fun epsilon_bps(cfg: &PoolConfig): u64            { cfg.epsilon_bps }
public fun k_scaling(cfg: &PoolConfig): u64              { cfg.k_scaling }
public fun grace_period_ms(cfg: &PoolConfig): u64        { cfg.grace_period_ms }
public fun protocol_fee_bps(cfg: &PoolConfig): u64       { cfg.protocol_fee_bps }
public fun keeper_tip_bps(cfg: &PoolConfig): u64         { cfg.keeper_tip_bps }
public fun staleness_threshold_ms(cfg: &PoolConfig): u64 { cfg.staleness_threshold_ms }
public fun min_strike(cfg: &PoolConfig): u64             { cfg.min_strike }
public fun tick_size(cfg: &PoolConfig): u64              { cfg.tick_size }
public fun max_strike(cfg: &PoolConfig): u64             { cfg.max_strike }
public fun admin_cap_id(cfg: &PoolConfig): ID            { cfg.admin_cap_id }

// === RangeParams accessors ===

public fun lower_snapped(r: &RangeParams): u64 { r.lower_snapped }
public fun upper_snapped(r: &RangeParams): u64 { r.upper_snapped }
public fun atm_iv(r: &RangeParams): u64        { r.atm_iv }
public fun delta(r: &RangeParams): u64         { r.delta }

// === Public API ===

/// Evaluates the SVI smile at log-moneyness k=0 to derive ATM implied vol.
///
/// Formula (all values 1e9-scaled):
///   rho_m       = mul_scaled(rho, m)
///   neg_rho_m   = -rho_m
///   sqrt_result = sqrt_fp(square_scaled(m) + sigma²/1e9)
///   inner       = neg_rho_m + sqrt_result        [must be ≥ 0]
///   implied_var = a + b × inner / 1e9
///   ATM_IV      = sqrt_fp(implied_var)
public fun svi_atm_iv(svi: &SVIParams): u64 {
    let a     = oracle_mod::svi_a(svi);
    let b     = oracle_mod::svi_b(svi);
    let rho   = oracle_mod::svi_rho(svi);
    let m_val = oracle_mod::svi_m(svi);
    let sigma = oracle_mod::svi_sigma(svi);

    let rho_m: I64     = i64_lib::mul_scaled(&rho, &m_val);
    let neg_rho_m: I64 = i64_lib::neg(&rho_m);

    let m_sq: u64     = i64_lib::square_scaled(&m_val);
    let sigma_sq: u64 = ((sigma as u128) * (sigma as u128) / (FLOAT_SCALING as u128)) as u64;
    let sqrt_result   = math::sqrt_fp(m_sq + sigma_sq);

    let inner = i64_lib::add(&neg_rho_m, &i64_lib::from_u64(sqrt_result));
    assert!(!i64_lib::is_negative(&inner), ENegativeVar);

    let inner_mag   = i64_lib::magnitude(&inner);
    let b_x_inner   = ((b as u128) * (inner_mag as u128) / (FLOAT_SCALING as u128)) as u64;
    math::sqrt_fp(a + b_x_inner)
}

/// delta = ATM_IV × sqrt(T / year) × V × k / FLOAT_SCALING³
public fun compute_delta(atm_iv_val: u64, t_secs: u64, v: u64, k: u64): u64 {
    let t_ratio = (t_secs as u128) * (FLOAT_SCALING as u128) / (SECONDS_PER_YEAR as u128);
    let sqrt_t  = math::sqrt_fp(t_ratio as u64) as u128;
    let fs      = FLOAT_SCALING as u128;
    let step1   = (atm_iv_val as u128) * sqrt_t / fs;
    let step2   = step1 * (v as u128);
    (step2 * (k as u128) / fs / fs) as u64
}

/// Snaps [V−delta, V+delta] to the oracle's discrete strike grid.
///
/// lower = floor((V−delta−min) / tick) × tick + min
/// upper =  ceil((V+delta−min) / tick) × tick + min
///
/// Aborts if delta < tick_size or the snapped bounds exceed the grid.
public fun snap_to_grid(
    v:          u64,
    delta_val:  u64,
    min_strike: u64,
    tick_size:  u64,
    max_strike: u64,
): RangeParams {
    assert!(delta_val >= tick_size, EDeltaTooSmall);

    assert!(v >= delta_val + min_strike, EBoundsExceeded);
    let lower_raw = v - delta_val;
    let lower     = (lower_raw - min_strike) / tick_size * tick_size + min_strike;
    assert!(lower >= min_strike, EBoundsExceeded);

    let upper_raw  = v + delta_val;
    assert!(upper_raw <= max_strike, EBoundsExceeded);
    let off_upper  = upper_raw - min_strike;
    let remainder  = off_upper % tick_size;
    let ceil_ticks = off_upper / tick_size + (if (remainder > 0) { 1 } else { 0 });
    let upper      = ceil_ticks * tick_size + min_strike;
    assert!(upper <= max_strike, EBoundsExceeded);

    RangeParams { lower_snapped: lower, upper_snapped: upper, atm_iv: 0, delta: delta_val }
}

/// Convenience wrapper for building range params from a live OracleSVI.
public fun build_range_params(
    oracle:  &OracleSVI,
    config:  &PoolConfig,
    v:       u64,
    clock:   &Clock,
): RangeParams {
    let svi    = oracle_mod::svi(oracle);
    let iv     = svi_atm_iv(&svi);
    let now_ms = clock.timestamp_ms();
    let expiry = oracle_mod::expiry(oracle);
    let t_secs = if (expiry > now_ms) { (expiry - now_ms) / 1_000 } else { 0 };
    let d      = compute_delta(iv, t_secs, v, config.k_scaling);
    let mut p  = snap_to_grid(v, d, config.min_strike, config.tick_size, config.max_strike);
    p.atm_iv   = iv;
    p.delta    = d;
    p
}
