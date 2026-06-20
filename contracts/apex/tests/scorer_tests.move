#[test_only]
module apex::scorer_tests;

use apex::scorer;

// Oracle result R = $103,200 → 10_320_000 (cents, 1e9-unscaled price)
const R:           u64 = 10_320_000;
const EPSILON_BPS: u64 = 1_500;
const T_OPEN:      u64 = 0;
const T_CUTOFF:    u64 = 10_000;
const FLOAT_SCALING: u64 = 1_000_000_000;

// === acc_score ===

#[test]
fun acc_perfect() { assert!(scorer::acc_score(R, R, EPSILON_BPS) == FLOAT_SCALING) }

#[test]
fun acc_over_epsilon() {
    let v_bad = R + R * 2_000 / 10_000;
    assert!(scorer::acc_score(v_bad, R, EPSILON_BPS) == 0)
}

#[test]
fun acc_alice() {
    // V=$103,150 → error_bps≈4 → acc≈0.9952
    let s = scorer::acc_score(10_315_000, R, EPSILON_BPS);
    assert!(s > 990_000_000 && s <= FLOAT_SCALING)
}

#[test]
fun acc_bob() {
    // V=$104,000 → error_bps≈77 → acc≈0.9281
    let s = scorer::acc_score(10_400_000, R, EPSILON_BPS);
    assert!(s > 920_000_000 && s < 940_000_000)
}

#[test]
fun acc_carol() {
    // V=$98,000 → error_bps≈503 → acc≈0.6645
    let s = scorer::acc_score(9_800_000, R, EPSILON_BPS);
    assert!(s > 650_000_000 && s < 680_000_000)
}

// === time_bonus ===

#[test]
fun time_alice() {
    // Committed at t_open → T=1.0 → bonus = 2.5e9
    let b = scorer::time_bonus(T_OPEN, T_OPEN, T_CUTOFF);
    let d = if (b >= 2_500_000_000) { b - 2_500_000_000 } else { 2_500_000_000 - b };
    assert!(d < 10_000_000)
}

#[test]
fun time_bob() {
    // Committed at midpoint → T=0.5 → bonus = 1.375e9
    let t_bob = T_OPEN + (T_CUTOFF - T_OPEN) / 2;
    let b = scorer::time_bonus(t_bob, T_OPEN, T_CUTOFF);
    let d = if (b >= 1_375_000_000) { b - 1_375_000_000 } else { 1_375_000_000 - b };
    assert!(d < 20_000_000)
}

#[test]
fun time_carol() {
    // Committed at 95% through → T=0.05 → bonus ≈ 1.00375e9
    let t_carol = T_OPEN + (T_CUTOFF - T_OPEN) * 95 / 100;
    let b = scorer::time_bonus(t_carol, T_OPEN, T_CUTOFF);
    assert!(b > FLOAT_SCALING && b < 1_050_000_000)
}

#[test]
fun time_after_cutoff() {
    assert!(scorer::time_bonus(T_CUTOFF + 1, T_OPEN, T_CUTOFF) == FLOAT_SCALING)
}

// === composite_weight (no conviction — commit-reveal is the commitment mechanism) ===
// weight = entry_fee × acc × time / FLOAT_SCALING²
// entry_fee = 500_000_000 (0.5 DUSDC at 1e9 scaling)

#[test]
fun weight_alice() {
    // acc≈0.9952, time=2.5 → weight ≈ 500e6 × 0.9952 × 2.5 = 1_244_000_000
    let w = scorer::composite_weight(
        500_000_000,
        scorer::acc_score(10_315_000, R, EPSILON_BPS),
        scorer::time_bonus(T_OPEN, T_OPEN, T_CUTOFF),
    );
    assert!(w > 1_100_000_000 && w < 1_400_000_000)
}

#[test]
fun weight_bob() {
    // acc≈0.9281, time=1.375 → weight ≈ 500e6 × 0.9281 × 1.375 = 637_568_750
    let w = scorer::composite_weight(
        500_000_000,
        scorer::acc_score(10_400_000, R, EPSILON_BPS),
        scorer::time_bonus(T_OPEN + (T_CUTOFF - T_OPEN) / 2, T_OPEN, T_CUTOFF),
    );
    assert!(w > 500_000_000 && w < 800_000_000)
}

#[test]
fun weight_carol() {
    // acc≈0.6645, time≈1.004 → weight ≈ 500e6 × 0.6645 × 1.004 = 333_000_000
    let w = scorer::composite_weight(
        500_000_000,
        scorer::acc_score(9_800_000, R, EPSILON_BPS),
        scorer::time_bonus(T_OPEN + (T_CUTOFF - T_OPEN) * 95 / 100, T_OPEN, T_CUTOFF),
    );
    assert!(w > 250_000_000 && w < 430_000_000)
}

#[test]
fun ranking_alice_gt_bob() {
    let w_alice = scorer::composite_weight(
        500_000_000,
        scorer::acc_score(10_315_000, R, EPSILON_BPS),
        scorer::time_bonus(T_OPEN, T_OPEN, T_CUTOFF),
    );
    let w_bob = scorer::composite_weight(
        500_000_000,
        scorer::acc_score(10_400_000, R, EPSILON_BPS),
        scorer::time_bonus(T_OPEN + (T_CUTOFF - T_OPEN) / 2, T_OPEN, T_CUTOFF),
    );
    assert!(w_alice > w_bob)
}
