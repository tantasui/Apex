/// Pool lifecycle state machine — custodian of the dUSDC prize escrow.
/// Trading capital (DeepBook range positions) never passes through this module.
/// Only entry fees flow in; prize shares flow out on distribution.
module apex::apex_pool;

use sui::balance::{Self, Balance};
use sui::clock::Clock;
use sui::coin::Coin;
use sui::event;
use sui::hash;
use sui::table::{Self, Table};
use dusdc::dusdc::DUSDC;
use deepbook_predict::range_key::{Self as range_key, RangeKey};
use deepbook_predict::oracle::{Self as oracle_mod, OracleSVI};
use apex::bridge::{Self, PoolConfig};
use apex::scorer;
use apex::reputation::{Self, FRS};

// === Error constants ===

#[error]
const EWrongState: vector<u8> = b"Pool is not in the expected state for this operation";
#[error]
const EAlreadyCommitted: vector<u8> = b"Sender has already committed to this pool";
#[error]
const ENotCommitted: vector<u8> = b"Sender has not committed to this pool";
#[error]
const EHashMismatch: vector<u8> = b"Revealed value does not match the committed hash";
#[error]
const EAlreadyRevealed: vector<u8> = b"Sender has already revealed in this pool";
#[error]
const ENotRevealed: vector<u8> = b"Must reveal before recording a range key";
#[error]
const EDeadlineNotPassed: vector<u8> = b"Deadline has not yet passed";
#[error]
const EDeadlinePassed: vector<u8> = b"Deadline has already passed";
#[error]
const EWrongOracle: vector<u8> = b"Oracle does not match the pool's registered oracle";
#[error]
const ENotSettled: vector<u8> = b"Oracle has not yet settled";
#[error]
const EWrongEntryFee: vector<u8> = b"Entry fee does not match the pool's required amount";
#[error]
const EInvalidDeadlines: vector<u8> = b"Must satisfy: now < commit_deadline < reveal_deadline < oracle_expiry";
#[error]
const ERangeKeyAlreadyRecorded: vector<u8> = b"Range key already recorded for this participant";

// === Enums ===

public enum PoolState has copy, drop, store {
    Open,
    Closed,
    Locked,
    Scored,
    Distributed,
}

// === Structs ===

/// Shared object — one per forecasting pool.
public struct Pool has key {
    id:                UID,
    oracle_id:         ID,
    oracle_expiry:     u64,
    state:             PoolState,
    start_time:        u64,
    commit_deadline:   u64,
    reveal_deadline:   u64,
    entry_fee_amount:  u64,
    prize_escrow:      Balance<DUSDC>,
    predictions:       Table<address, Prediction>,
    participants:      vector<address>,
    reveal_count:      u64,
    forfeited_count:   u64,
    total_weight:      u128,
    oracle_result:     Option<u64>,
    participant_count: u64,
}

/// One entry per participant — covers commit, reveal, score, and payout.
public struct Prediction has store {
    commitment_hash:       vector<u8>,
    commit_timestamp:      u64,
    entry_fee:             u64,
    predicted_price:       Option<u64>,
    crowd_median_estimate: Option<u64>,
    range_key:             Option<RangeKey>,
    range_quantity:        Option<u64>,
    revealed:              bool,
    acc_score:             u64,
    time_bonus:            u64,
    composite_weight:      u128,
    apex_payout:           u64,
    claimed:               bool,
}

/// Held by keeper wallet — gates resolve and distribute.
public struct KeeperCap has key, store { id: UID }

/// Held by deployer — gates admin operations.
public struct AdminCap has key, store { id: UID }

// === Events ===

public struct PoolCreated has copy, drop {
    pool_id:          ID,
    oracle_id:        ID,
    commit_deadline:  u64,
    reveal_deadline:  u64,
    entry_fee_amount: u64,
}

public struct CommitSubmitted has copy, drop {
    pool_id:     ID,
    participant: address,
    entry_fee:   u64,
    timestamp:   u64,
}

public struct RevealSubmitted has copy, drop {
    pool_id:               ID,
    participant:           address,
    predicted_price:       u64,
    crowd_median_estimate: u64,
}

public struct PoolLocked has copy, drop {
    pool_id:         ID,
    reveal_count:    u64,
    forfeited_count: u64,
}

public struct PoolResolved has copy, drop {
    pool_id:       ID,
    oracle_result: u64,
    total_weight:  u128,
}

public struct PrizeDistributed has copy, drop {
    pool_id:           ID,
    total_prize:       u64,
    participant_count: u64,
}

public struct ParticipantPaid has copy, drop {
    pool_id:          ID,
    participant:      address,
    apex_payout:      u64,
    acc_score:        u64,
    composite_weight: u128,
}

// === Init ===

fun init(ctx: &mut TxContext) {
    transfer::transfer(AdminCap { id: object::new(ctx) }, ctx.sender());
}

// === Admin ===

entry fun create_pool_config(
    _:                      &AdminCap,
    epsilon_bps:            u64,
    k_scaling:              u64,
    grace_period_ms:        u64,
    protocol_fee_bps:       u64,
    keeper_tip_bps:         u64,
    staleness_threshold_ms: u64,
    min_strike:             u64,
    tick_size:              u64,
    max_strike:             u64,
    ctx:                    &mut TxContext,
) {
    let admin_cap_id = object::id_from_address(ctx.sender());
    let cfg = bridge::new_pool_config(
        epsilon_bps, k_scaling, grace_period_ms,
        protocol_fee_bps, keeper_tip_bps, staleness_threshold_ms,
        min_strike, tick_size, max_strike, admin_cap_id, ctx,
    );
    transfer::public_share_object(cfg);
}

entry fun issue_keeper_cap(_: &AdminCap, recipient: address, ctx: &mut TxContext) {
    transfer::transfer(KeeperCap { id: object::new(ctx) }, recipient);
}

// === Pool creation ===

entry fun create_pool(
    oracle_id:        ID,
    oracle_expiry:    u64,
    commit_deadline:  u64,
    reveal_deadline:  u64,
    entry_fee_amount: u64,
    clock:            &Clock,
    ctx:              &mut TxContext,
) {
    let now = clock.timestamp_ms();
    assert!(
        now < commit_deadline
        && commit_deadline < reveal_deadline
        && reveal_deadline < oracle_expiry,
        EInvalidDeadlines,
    );
    let pool_uid = object::new(ctx);
    let pool_id  = pool_uid.to_inner();
    let pool = Pool {
        id:                pool_uid,
        oracle_id,
        oracle_expiry,
        state:             PoolState::Open,
        start_time:        now,
        commit_deadline,
        reveal_deadline,
        entry_fee_amount,
        prize_escrow:      balance::zero(),
        predictions:       table::new(ctx),
        participants:      vector::empty(),
        reveal_count:      0,
        forfeited_count:   0,
        total_weight:      0,
        oracle_result:     option::none(),
        participant_count: 0,
    };
    event::emit(PoolCreated { pool_id, oracle_id, commit_deadline, reveal_deadline, entry_fee_amount });
    transfer::share_object(pool);
}

// === Commit ===

entry fun commit(
    pool:      &mut Pool,
    entry_fee: Coin<DUSDC>,
    hash:      vector<u8>,
    clock:     &Clock,
    ctx:       &TxContext,
) {
    assert!(pool.state == PoolState::Open, EWrongState);
    assert!(clock.timestamp_ms() <= pool.commit_deadline, EDeadlinePassed);

    let sender = ctx.sender();
    assert!(!pool.predictions.contains(sender), EAlreadyCommitted);
    assert!(entry_fee.value() == pool.entry_fee_amount, EWrongEntryFee);

    let fee_amount = entry_fee.value();
    pool.prize_escrow.join(entry_fee.into_balance());

    pool.predictions.add(sender, Prediction {
        commitment_hash:       hash,
        commit_timestamp:      clock.timestamp_ms(),
        entry_fee:             fee_amount,
        predicted_price:       option::none(),
        crowd_median_estimate: option::none(),
        range_key:             option::none(),
        range_quantity:        option::none(),
        revealed:              false,
        acc_score:             0,
        time_bonus:            0,
        composite_weight:      0,
        apex_payout:           0,
        claimed:               false,
    });
    pool.participants.push_back(sender);
    pool.participant_count = pool.participant_count + 1;

    event::emit(CommitSubmitted {
        pool_id: object::id(pool), participant: sender,
        entry_fee: fee_amount, timestamp: clock.timestamp_ms(),
    });
}

// === Reveal (CMD 1 of reveal PTB) ===

/// Verifies sealed hash and records predicted_price + crowd_median_estimate.
/// Composes with expiry_market::mint as CMD 2 in the same participant-signed PTB.
entry fun reveal(
    pool:                  &mut Pool,
    predicted_price:       u64,
    salt:                  vector<u8>,
    crowd_median_estimate: u64,
    clock:                 &Clock,
    ctx:                   &TxContext,
) {
    assert!(pool.state == PoolState::Closed, EWrongState);
    assert!(clock.timestamp_ms() <= pool.reveal_deadline, EDeadlinePassed);

    let sender = ctx.sender();
    assert!(pool.predictions.contains(sender), ENotCommitted);
    assert!(!pool.predictions.borrow(sender).revealed, EAlreadyRevealed);

    let mut preimage = std::bcs::to_bytes(&predicted_price);
    preimage.append(salt);
    let computed = hash::keccak256(&preimage);
    assert!(computed == pool.predictions.borrow(sender).commitment_hash, EHashMismatch);

    let pred = pool.predictions.borrow_mut(sender);
    pred.predicted_price       = option::some(predicted_price);
    pred.crowd_median_estimate = option::some(crowd_median_estimate);
    pred.revealed              = true;
    pool.reveal_count          = pool.reveal_count + 1;

    event::emit(RevealSubmitted {
        pool_id: object::id(pool), participant: sender,
        predicted_price, crowd_median_estimate,
    });
}

// === Record range key (optional CMD 3 in reveal PTB) ===

entry fun record_range_key(
    pool:           &mut Pool,
    oracle_id:      address,
    expiry:         u64,
    lower_strike:   u64,
    higher_strike:  u64,
    range_quantity: u64,
    ctx:            &TxContext,
) {
    assert!(pool.state == PoolState::Closed, EWrongState);
    let sender = ctx.sender();
    assert!(pool.predictions.contains(sender), ENotCommitted);
    assert!(pool.predictions.borrow(sender).revealed, ENotRevealed);
    assert!(pool.predictions.borrow(sender).range_key.is_none(), ERangeKeyAlreadyRecorded);

    let rk = range_key::new(oracle_id.to_id(), expiry, lower_strike, higher_strike);
    let pred = pool.predictions.borrow_mut(sender);
    pred.range_key      = option::some(rk);
    pred.range_quantity = option::some(range_quantity);
}

// === State transitions (permissionless) ===

entry fun close_pool(pool: &mut Pool, clock: &Clock) {
    assert!(pool.state == PoolState::Open, EWrongState);
    assert!(clock.timestamp_ms() > pool.commit_deadline, EDeadlineNotPassed);
    pool.state = PoolState::Closed;
}

entry fun lock_pool(pool: &mut Pool, clock: &Clock) {
    assert!(pool.state == PoolState::Closed, EWrongState);
    assert!(clock.timestamp_ms() > pool.reveal_deadline, EDeadlineNotPassed);

    let forfeited_count    = pool.participant_count - pool.reveal_count;
    pool.forfeited_count   = forfeited_count;
    pool.state             = PoolState::Locked;

    event::emit(PoolLocked {
        pool_id: object::id(pool),
        reveal_count: pool.reveal_count,
        forfeited_count,
    });
}

// === Keeper: resolve ===

/// Reads settlement price directly from the oracle — keeper cannot supply
/// a fabricated result. Transitions Locked → Scored.
entry fun resolve(
    pool:   &mut Pool,
    oracle: &OracleSVI,
    config: &PoolConfig,
    _:      &KeeperCap,
    _:      &Clock,
) {
    assert!(pool.state == PoolState::Locked, EWrongState);
    assert!(oracle_mod::id(oracle) == pool.oracle_id, EWrongOracle);
    assert!(oracle_mod::is_settled(oracle), ENotSettled);

    let raw = oracle_mod::settlement_price(oracle);
    assert!(raw.is_some(), ENotSettled);
    let oracle_result = *raw.borrow();
    pool.oracle_result = option::some(oracle_result);

    let epsilon_bps  = bridge::epsilon_bps(config);
    let t_open       = pool.start_time;
    let t_cutoff     = pool.commit_deadline;
    let n            = pool.participants.length();
    let mut i        = 0u64;
    let mut total_wt = 0u128;

    while (i < n) {
        let addr = *pool.participants.borrow(i);
        if (pool.predictions.borrow(addr).revealed) {
            let pred      = pool.predictions.borrow(addr);
            let price     = *pred.predicted_price.borrow();
            let entry_fee = pred.entry_fee;
            let commit_ts = pred.commit_timestamp;
            let acc  = scorer::acc_score(price, oracle_result, epsilon_bps);
            let tb   = scorer::time_bonus(commit_ts, t_open, t_cutoff);
            let wt   = scorer::composite_weight(entry_fee, acc, tb);
            let pred = pool.predictions.borrow_mut(addr);
            pred.acc_score        = acc;
            pred.time_bonus       = tb;
            pred.composite_weight = wt;
            total_wt = total_wt + wt;
        };
        i = i + 1;
    };

    pool.total_weight = total_wt;
    pool.state        = PoolState::Scored;

    event::emit(PoolResolved { pool_id: object::id(pool), oracle_result, total_weight: total_wt });
}

// === Keeper: distribute ===

/// Sends weighted prize shares from prize_escrow (entry fees only — never
/// DeepBook funds). Non-revealer fees stay in the pool and are distributed
/// proportionally to revealers as a bonus.
entry fun distribute(
    pool:   &mut Pool,
    config: &PoolConfig,
    _:      &KeeperCap,
    ctx:    &mut TxContext,
) {
    assert!(pool.state == PoolState::Scored, EWrongState);

    let pool_id          = object::id(pool);
    let total_balance    = pool.prize_escrow.value();
    let total_weight     = pool.total_weight;
    let protocol_fee_bps = bridge::protocol_fee_bps(config);
    let keeper_tip_bps   = bridge::keeper_tip_bps(config);

    let protocol_fee  = total_balance * protocol_fee_bps / 10_000;
    let keeper_tip    = total_balance * keeper_tip_bps   / 10_000;
    let distributable = total_balance - protocol_fee - keeper_tip;

    if (keeper_tip > 0) {
        let tip = pool.prize_escrow.split(keeper_tip).into_coin(ctx);
        transfer::public_transfer(tip, ctx.sender());
    };

    let n     = pool.participants.length();
    let mut i = 0u64;
    while (i < n) {
        let addr = *pool.participants.borrow(i);
        if (pool.predictions.borrow(addr).revealed) {
            let cw     = pool.predictions.borrow(addr).composite_weight;
            let payout = if (total_weight == 0) { 0 }
                         else { ((distributable as u128) * cw / total_weight) as u64 };

            let pred = pool.predictions.borrow_mut(addr);
            pred.apex_payout = payout;
            pred.claimed     = true;

            if (payout > 0) {
                let p = pool.prize_escrow.split(payout).into_coin(ctx);
                transfer::public_transfer(p, addr);
            };

            let score = pool.predictions.borrow(addr);
            event::emit(ParticipantPaid {
                pool_id, participant: addr, apex_payout: payout,
                acc_score: score.acc_score, composite_weight: score.composite_weight,
            });
        };
        i = i + 1;
    };

    event::emit(PrizeDistributed {
        pool_id, total_prize: total_balance, participant_count: pool.participant_count,
    });
    pool.state = PoolState::Distributed;
}

// === FRS update (participant-called after Distributed) ===

entry fun update_participant_frs(
    pool:  &Pool,
    frs:   &mut FRS,
    clock: &Clock,
    ctx:   &TxContext,
) {
    assert!(pool.state == PoolState::Distributed, EWrongState);
    let addr = ctx.sender();
    assert!(pool.predictions.contains(addr), ENotCommitted);
    assert!(pool.predictions.borrow(addr).revealed, ENotRevealed);
    reputation::append_settlement(frs, pool.predictions.borrow(addr).acc_score, object::id(pool), clock, ctx);
}

// === Read helpers ===

public fun state(pool: &Pool): &PoolState          { &pool.state }
public fun oracle_id(pool: &Pool): ID              { pool.oracle_id }
public fun commit_deadline(pool: &Pool): u64       { pool.commit_deadline }
public fun reveal_deadline(pool: &Pool): u64       { pool.reveal_deadline }
public fun entry_fee_amount(pool: &Pool): u64      { pool.entry_fee_amount }
public fun total_weight(pool: &Pool): u128         { pool.total_weight }
public fun oracle_result(pool: &Pool): Option<u64> { pool.oracle_result }
public fun participant_count(pool: &Pool): u64     { pool.participant_count }
public fun reveal_count(pool: &Pool): u64          { pool.reveal_count }
public fun has_commit(pool: &Pool, a: address): bool {
    pool.predictions.contains(a)
}
public fun has_reveal(pool: &Pool, a: address): bool {
    pool.predictions.contains(a) && pool.predictions.borrow(a).revealed
}
public fun is_open(pool: &Pool): bool        { pool.state == PoolState::Open }
public fun is_distributed(pool: &Pool): bool { pool.state == PoolState::Distributed }

// === Test helpers ===

#[test_only]
public fun test_init(ctx: &mut TxContext) { init(ctx); }

/// Resolves a pool in tests without a real MarketOracle object.
#[test_only]
public fun test_resolve(
    pool:          &mut Pool,
    oracle_result: u64,
    config:        &PoolConfig,
    _:             &KeeperCap,
    _:             &Clock,
) {
    assert!(pool.state == PoolState::Locked, EWrongState);
    pool.oracle_result = option::some(oracle_result);

    let epsilon_bps  = bridge::epsilon_bps(config);
    let t_open       = pool.start_time;
    let t_cutoff     = pool.commit_deadline;
    let n            = pool.participants.length();
    let mut i        = 0u64;
    let mut total_wt = 0u128;

    while (i < n) {
        let addr = *pool.participants.borrow(i);
        if (pool.predictions.borrow(addr).revealed) {
            let pred      = pool.predictions.borrow(addr);
            let price     = *pred.predicted_price.borrow();
            let entry_fee = pred.entry_fee;
            let commit_ts = pred.commit_timestamp;
            let acc  = scorer::acc_score(price, oracle_result, epsilon_bps);
            let tb   = scorer::time_bonus(commit_ts, t_open, t_cutoff);
            let wt   = scorer::composite_weight(entry_fee, acc, tb);
            let pred = pool.predictions.borrow_mut(addr);
            pred.acc_score        = acc;
            pred.time_bonus       = tb;
            pred.composite_weight = wt;
            total_wt = total_wt + wt;
        };
        i = i + 1;
    };

    pool.total_weight = total_wt;
    pool.state        = PoolState::Scored;
}
