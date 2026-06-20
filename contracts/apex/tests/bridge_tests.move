#[test_only]
module apex::bridge_tests;

use apex::apex_math as math;
use apex::bridge;
use deepbook_predict::oracle as oracle;
use deepbook_predict::i64 as i64_lib;

const FLOAT_SCALING: u64 = 1_000_000_000;

// === sqrt_fp ===

#[test]
fun sqrt_fp_zero() { assert!(math::sqrt_fp(0) == 0) }

#[test]
fun sqrt_fp_one() {
    // sqrt_fp(1e9) = sqrt(1) × 1e9 = 1e9
    assert!(math::sqrt_fp(FLOAT_SCALING) == FLOAT_SCALING)
}

#[test]
fun sqrt_fp_four() {
    // sqrt_fp(4 × 1e9) = 2 × 1e9
    let r = math::sqrt_fp(4 * FLOAT_SCALING);
    let e = 2 * FLOAT_SCALING;
    let d = if (r >= e) { r - e } else { e - r };
    assert!(d <= 1)
}

#[test]
fun sqrt_fp_twenty_five() {
    let r = math::sqrt_fp(25 * FLOAT_SCALING);
    let e = 5 * FLOAT_SCALING;
    let d = if (r >= e) { r - e } else { e - r };
    assert!(d <= 1)
}

#[test]
fun sqrt_fp_fractional() {
    // sqrt_fp(0.25 × 1e9) = 0.5 × 1e9
    let r = math::sqrt_fp(250_000_000);
    let e = 500_000_000u64;
    let d = if (r >= e) { r - e } else { e - r };
    assert!(d <= 100)
}

// === snap_to_grid ===

#[test]
fun snap_exact_bounds() {
    // lower_raw=95_000, upper_raw=105_000 — both on grid
    let p = bridge::snap_to_grid(100_000, 5_000, 90_000, 1_000, 110_000);
    assert!(bridge::lower_snapped(&p) == 95_000);
    assert!(bridge::upper_snapped(&p) == 105_000);
    assert!(bridge::delta(&p) == 5_000);
}

#[test]
fun snap_floor_ceil() {
    // lower_raw=95_800 → floor 95_000; upper_raw=104_800 → ceil 105_000
    let p = bridge::snap_to_grid(100_300, 4_500, 90_000, 1_000, 110_000);
    assert!(bridge::lower_snapped(&p) == 95_000);
    assert!(bridge::upper_snapped(&p) == 105_000);
}

#[test, expected_failure]
fun snap_delta_too_small() {
    bridge::snap_to_grid(100_000, 500, 90_000, 1_000, 110_000);
}

#[test, expected_failure]
fun snap_upper_exceeds_max() {
    bridge::snap_to_grid(108_000, 5_000, 90_000, 1_000, 110_000);
}

#[test, expected_failure]
fun snap_lower_below_min() {
    bridge::snap_to_grid(91_000, 5_000, 90_000, 1_000, 110_000);
}

// === svi_atm_iv ===

#[test]
fun atm_iv_m_zero() {
    // m=0: inner = sigma; implied_var = a + b×sigma; ATM_IV = sqrt(implied_var)
    // a=0.02, b=0.10, sigma=0.20 → implied_var=0.04 → ATM_IV=0.20 → 200_000_000
    let svi = oracle::new_svi_params(
        20_000_000,
        100_000_000,
        i64_lib::from_parts(300_000_000, true), // rho = -0.3 (irrelevant at m=0)
        i64_lib::zero(),
        200_000_000,
    );
    let iv  = bridge::svi_atm_iv(&svi);
    let exp = 200_000_000u64;
    let d   = if (iv >= exp) { iv - exp } else { exp - iv };
    assert!(d < 100_000)
}

#[test]
fun atm_iv_nonzero_m() {
    // Expected ~146_680_000 (see bridge.move docs)
    let svi = oracle::new_svi_params(
        10_000_000,
        50_000_000,
        i64_lib::from_parts(500_000_000, true),
        i64_lib::from_u64(100_000_000),
        150_000_000,
    );
    let iv = bridge::svi_atm_iv(&svi);
    assert!(iv > 130_000_000 && iv < 160_000_000)
}

// === compute_delta ===

#[test]
fun compute_delta_reasonable() {
    // atm_iv=20%, T=6 months, V=BTC $60k (cents), k=0.5 → delta ~$4,242 in cents
    let d = bridge::compute_delta(200_000_000, 15_768_000, 6_000_000, 500_000_000);
    assert!(d > 300_000 && d < 600_000)
}
