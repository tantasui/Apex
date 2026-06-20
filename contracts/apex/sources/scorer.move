/// Pure scoring functions — no objects, no state, no transfers.
module apex::scorer;

// === Constants ===

const FLOAT_SCALING:      u64  = 1_000_000_000;
const FLOAT_SCALING_U128: u128 = 1_000_000_000;
const MAX_TIME_BONUS:     u64  = 2_500_000_000;

// === Functions ===

/// Accuracy score in [0, 1e9].
///
/// error_bps = |V − R| × 10_000 / R
/// Returns 0 if error_bps > epsilon_bps,
/// else 1e9² / (1e9 + error_bps × 1_000_000).
public fun acc_score(v: u64, r: u64, epsilon_bps: u64): u64 {
    let diff      = if (v >= r) { v - r } else { r - v };
    let error_bps = diff * 10_000 / r;
    if (error_bps > epsilon_bps) return 0;
    let denom = FLOAT_SCALING_U128 + (error_bps as u128) * 1_000_000;
    (FLOAT_SCALING_U128 * FLOAT_SCALING_U128 / denom) as u64
}

/// Time bonus in [1e9, 2.5e9].
///
/// T = (cutoff − commit) / (cutoff − open)  [1e9-scaled]
/// bonus = 1e9 + 1.5e9 × T²
/// Earlier commits yield higher T and thus larger bonuses.
public fun time_bonus(t_commit: u64, t_open: u64, t_cutoff: u64): u64 {
    if (t_cutoff <= t_open) return FLOAT_SCALING;

    let window    = t_cutoff - t_open;
    let remaining = if (t_commit <= t_open) { window }
                    else if (t_commit >= t_cutoff) { 0 }
                    else { t_cutoff - t_commit };

    let t_scaled = (remaining as u128) * FLOAT_SCALING_U128 / (window as u128);
    let t_sq     = t_scaled * t_scaled / FLOAT_SCALING_U128;
    let bonus    = FLOAT_SCALING_U128 + 1_500_000_000u128 * t_sq / FLOAT_SCALING_U128;
    if (bonus > MAX_TIME_BONUS as u128) MAX_TIME_BONUS else bonus as u64
}

/// Composite weight = entry_fee × acc × time / FLOAT_SCALING².
/// ConvictionBonus removed — the commit-reveal scheme is itself the conviction mechanism.
/// Returns u128 to prevent overflow on large stakes.
public fun composite_weight(entry_fee: u64, acc: u64, time: u64): u128 {
    let fs = FLOAT_SCALING_U128;
    let w1 = (entry_fee as u128) * (acc as u128) / fs;
    w1 * (time as u128) / fs
}
