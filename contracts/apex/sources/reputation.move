/// Forecaster Reputation Score (FRS) — owned objects tracking participant stats.
///
/// append_settlement is public(package) so only apex::pool can call it.
/// No WriteCap needed — package visibility enforces the same guarantee.
module apex::reputation;

use sui::clock::Clock;
use sui::event;

// === Constants ===

const TIER_OBSERVER: u8 = 0;
const TIER_ANALYST:  u8 = 1;
const TIER_EXPERT:   u8 = 2;
const TIER_APEX:     u8 = 3;

const ANALYST_MIN_POOLS:   u64 = 10;
const ANALYST_MIN_ACC_BPS: u64 = 5_500;
const EXPERT_MIN_POOLS:    u64 = 30;
const EXPERT_MIN_ACC_BPS:  u64 = 6_500;
const APEX_MIN_POOLS:      u64 = 75;
const APEX_MIN_ACC_BPS:    u64 = 7_500;

const FLOAT_SCALING: u64 = 1_000_000_000;

// === Structs ===

/// Owned by the participant wallet. Tracks lifetime stats and tier.
public struct FRS has key, store {
    id:                    UID,
    pool_count:            u64,
    lifetime_accuracy_bps: u64,
    best_streak:           u64,
    current_streak:        u64,
    tier:                  u8,
    last_pool_id:          Option<ID>,
    last_updated:          u64,
    version:               u8,
}

/// Copyable read-only snapshot — safe to return from view functions.
public struct FRSView has copy, drop {
    pool_count:            u64,
    lifetime_accuracy_bps: u64,
    best_streak:           u64,
    tier:                  u8,
    tier_label:            vector<u8>,
}

// === Events ===

public struct FRSCreated has copy, drop {
    participant: address,
    pool_id:     ID,
}

public struct FRSSettled has copy, drop {
    participant:           address,
    pool_id:               ID,
    new_tier:              u8,
    lifetime_accuracy_bps: u64,
    pool_count:            u64,
}

public struct TierUpgraded has copy, drop {
    participant: address,
    old_tier:    u8,
    new_tier:    u8,
}

// === Public functions ===

/// Creates a fresh FRS for a participant and transfers it to their wallet.
/// Called by apex::pool on first commit.
public fun init_frs(recipient: address, pool_id: ID, clock: &Clock, ctx: &mut TxContext) {
    let frs = FRS {
        id:                    object::new(ctx),
        pool_count:            0,
        lifetime_accuracy_bps: 0,
        best_streak:           0,
        current_streak:        0,
        tier:                  TIER_OBSERVER,
        last_pool_id:          option::none(),
        last_updated:          clock.timestamp_ms(),
        version:               1,
    };
    event::emit(FRSCreated { participant: recipient, pool_id });
    transfer::transfer(frs, recipient);
}

/// Returns a copyable view of the FRS — no capability required.
public fun read_frs(frs: &FRS): FRSView {
    FRSView {
        pool_count:            frs.pool_count,
        lifetime_accuracy_bps: frs.lifetime_accuracy_bps,
        best_streak:           frs.best_streak,
        tier:                  frs.tier,
        tier_label:            tier_label(frs.tier),
    }
}

/// Returns the numeric tier (0-3).
public fun tier_of(frs: &FRS): u8 { frs.tier }

// === FRSView accessors ===

public fun view_pool_count(v: &FRSView): u64        { v.pool_count }
public fun view_accuracy_bps(v: &FRSView): u64      { v.lifetime_accuracy_bps }
public fun view_best_streak(v: &FRSView): u64       { v.best_streak }
public fun view_tier(v: &FRSView): u8               { v.tier }
public fun view_tier_label(v: &FRSView): vector<u8> { v.tier_label }

// === Package-internal functions ===

/// Records a settlement result into the FRS.
/// Gated to public(package) — only apex::pool may call this.
/// acc_score is 1e9-scaled; converted to bps internally.
public(package) fun append_settlement(
    frs:       &mut FRS,
    acc_score: u64,
    pool_id:   ID,
    clock:     &Clock,
    ctx:       &TxContext,
) {
    let participant = ctx.sender();
    let old_tier    = frs.tier;
    let acc_bps     = (acc_score as u128) * 10_000 / (FLOAT_SCALING as u128);
    let n           = frs.pool_count;

    frs.lifetime_accuracy_bps = if (n == 0) {
        acc_bps as u64
    } else {
        (((frs.lifetime_accuracy_bps as u128) * (n as u128) + acc_bps) / ((n as u128) + 1)) as u64
    };
    frs.pool_count   = n + 1;
    frs.last_pool_id = option::some(pool_id);
    frs.last_updated = clock.timestamp_ms();

    if (acc_bps as u64 >= 7_500) {
        frs.current_streak = frs.current_streak + 1;
        if (frs.current_streak > frs.best_streak) { frs.best_streak = frs.current_streak; };
    } else {
        frs.current_streak = 0;
    };

    recalculate_tier(frs);
    let new_tier = frs.tier;

    event::emit(FRSSettled {
        participant, pool_id, new_tier,
        lifetime_accuracy_bps: frs.lifetime_accuracy_bps,
        pool_count: frs.pool_count,
    });
    if (new_tier > old_tier) {
        event::emit(TierUpgraded { participant, old_tier, new_tier });
    };
}

// === Private helpers ===

fun recalculate_tier(frs: &mut FRS) {
    frs.tier = if (frs.pool_count >= APEX_MIN_POOLS && frs.lifetime_accuracy_bps >= APEX_MIN_ACC_BPS) {
        TIER_APEX
    } else if (frs.pool_count >= EXPERT_MIN_POOLS && frs.lifetime_accuracy_bps >= EXPERT_MIN_ACC_BPS) {
        TIER_EXPERT
    } else if (frs.pool_count >= ANALYST_MIN_POOLS && frs.lifetime_accuracy_bps >= ANALYST_MIN_ACC_BPS) {
        TIER_ANALYST
    } else {
        TIER_OBSERVER
    };
}

fun tier_label(tier: u8): vector<u8> {
    if (tier == TIER_APEX)         b"APEX"
    else if (tier == TIER_EXPERT)  b"EXPERT"
    else if (tier == TIER_ANALYST) b"ANALYST"
    else                           b"OBSERVER"
}
