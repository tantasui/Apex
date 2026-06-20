#[test_only]
module apex::apex_pool_tests;

use sui::test_scenario::{Self as ts, Scenario};
use sui::clock;
use sui::coin;
use dusdc::dusdc::DUSDC;
use apex::bridge::PoolConfig;
use apex::apex_pool::{Self as pool, Pool, AdminCap, KeeperCap};

const ADMIN: address = @0xAD;
const ALICE: address = @0xA1;
const BOB:   address = @0xB0;

// Pool timestamps
const T_START:   u64 = 1_000;
const T_COMMIT:  u64 = 90_000_000;
const T_REVEAL:  u64 = 91_000_000;
const T_EXPIRY:  u64 = 100_000_000;
const ENTRY_FEE: u64 = 10_000_000;

// PoolConfig constants (used by tests that reach resolve/distribute)
const EPSILON_BPS:    u64 = 1_500;
const K_SCALING:      u64 = 500_000_000;
const GRACE_MS:       u64 = 600_000;
const PROTO_FEE_BPS:  u64 = 150;
const KEEPER_TIP_BPS: u64 = 30;
const MIN_STRIKE:     u64 = 90_000;
const TICK_SIZE:      u64 = 1_000;
const MAX_STRIKE:     u64 = 110_000;

// === Helpers ===

fun setup_config(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    let admin_cap = ts::take_from_sender<AdminCap>(scenario);
    pool::create_pool_config(
        &admin_cap,
        EPSILON_BPS, K_SCALING, GRACE_MS,
        PROTO_FEE_BPS, KEEPER_TIP_BPS, 900_000,
        MIN_STRIKE, TICK_SIZE, MAX_STRIKE,
        ts::ctx(scenario),
    );
    ts::return_to_sender(scenario, admin_cap);
}

fun issue_keeper(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    let admin_cap = ts::take_from_sender<AdminCap>(scenario);
    pool::issue_keeper_cap(&admin_cap, ADMIN, ts::ctx(scenario));
    ts::return_to_sender(scenario, admin_cap);
}

fun make_dusdc(amount: u64, scenario: &mut Scenario): coin::Coin<DUSDC> {
    coin::mint_for_testing<DUSDC>(amount, ts::ctx(scenario))
}

fun keccak_commit(value: u64, salt: vector<u8>): vector<u8> {
    let mut preimage = std::bcs::to_bytes(&value);
    preimage.append(salt);
    sui::hash::keccak256(&preimage)
}

fun create_test_pool(scenario: &mut Scenario) {
    ts::next_tx(scenario, ADMIN);
    let mut clk = clock::create_for_testing(ts::ctx(scenario));
    clock::set_for_testing(&mut clk, T_START);
    let oracle_id = object::id_from_address(@0xDEAD);
    pool::create_pool(oracle_id, T_EXPIRY, T_COMMIT, T_REVEAL, ENTRY_FEE, &clk, ts::ctx(scenario));
    clock::destroy_for_testing(clk);
}

// === Tests ===

#[test]
fun create_and_commit() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_START + 1_000);
        let fee  = make_dusdc(ENTRY_FEE, &mut scenario);
        let hash = keccak_commit(10_315_000, b"salt_32_bytes_padded_here_abcdef");
        pool::commit(&mut p, fee, hash, &clk, ts::ctx(&mut scenario));
        assert!(pool::has_commit(&p, ALICE));
        assert!(pool::participant_count(&p) == 1);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test]
fun close_after_deadline() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        pool::close_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test, expected_failure]
fun commit_after_deadline_fails() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        let fee = make_dusdc(ENTRY_FEE, &mut scenario);
        pool::commit(&mut p, fee, b"hash", &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test, expected_failure]
fun wrong_entry_fee_fails() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_START + 1_000);
        let fee = make_dusdc(ENTRY_FEE + 1, &mut scenario); // wrong amount
        pool::commit(&mut p, fee, b"hash", &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test, expected_failure]
fun reveal_wrong_hash_fails() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_START + 1_000);
        let fee  = make_dusdc(ENTRY_FEE, &mut scenario);
        let hash = keccak_commit(10_315_000, b"correct_salt_padded_to_32_bytes_");
        pool::commit(&mut p, fee, hash, &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        pool::close_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1_000);
        // Wrong price — hash won't match
        pool::reveal(&mut p, 99_999, b"correct_salt_padded_to_32_bytes_", 100_000, &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test]
fun reveal_success() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_START + 1_000);
        let fee  = make_dusdc(ENTRY_FEE, &mut scenario);
        let hash = keccak_commit(10_315_000, b"salt_32_bytes_padded_here_abcdef");
        pool::commit(&mut p, fee, hash, &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        pool::close_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1_000);
        pool::reveal(&mut p, 10_315_000, b"salt_32_bytes_padded_here_abcdef", 10_300_000, &clk, ts::ctx(&mut scenario));
        assert!(pool::has_reveal(&p, ALICE));
        assert!(pool::reveal_count(&p) == 1);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test, expected_failure]
fun lock_before_reveal_deadline_fails() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));

    create_test_pool(&mut scenario);

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        pool::close_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1); // before reveal deadline
        pool::lock_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    ts::end(scenario);
}

#[test]
fun full_lifecycle_one_participant() {
    let mut scenario = ts::begin(ADMIN);
    ts::next_tx(&mut scenario, ADMIN);
    pool::test_init(ts::ctx(&mut scenario));
    setup_config(&mut scenario);
    issue_keeper(&mut scenario);

    create_test_pool(&mut scenario);

    // Alice commits
    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_START);
        let fee  = make_dusdc(ENTRY_FEE, &mut scenario);
        let hash = keccak_commit(10_315_000, b"salt_32_bytes_padded_here_abcdef");
        pool::commit(&mut p, fee, hash, &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    // Close
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1);
        pool::close_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    // Alice reveals
    ts::next_tx(&mut scenario, ALICE);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_COMMIT + 1_000);
        pool::reveal(&mut p, 10_315_000, b"salt_32_bytes_padded_here_abcdef", 10_300_000, &clk, ts::ctx(&mut scenario));
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    // Lock
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p   = ts::take_shared<Pool>(&scenario);
        let mut clk = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_REVEAL + 1);
        pool::lock_pool(&mut p, &clk);
        ts::return_shared(p);
        clock::destroy_for_testing(clk);
    };

    // Keeper resolves (oracle_result = 10_320_000)
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p       = ts::take_shared<Pool>(&scenario);
        let config      = ts::take_shared<PoolConfig>(&scenario);
        let keeper_cap  = ts::take_from_sender<KeeperCap>(&scenario);
        let mut clk     = clock::create_for_testing(ts::ctx(&mut scenario));
        clock::set_for_testing(&mut clk, T_EXPIRY + 1_000);
        pool::test_resolve(&mut p, 10_320_000, &config, &keeper_cap, &clk);
        assert!(pool::total_weight(&p) > 0);
        ts::return_shared(p);
        ts::return_shared(config);
        ts::return_to_sender(&scenario, keeper_cap);
        clock::destroy_for_testing(clk);
    };

    // Keeper distributes
    ts::next_tx(&mut scenario, ADMIN);
    {
        let mut p      = ts::take_shared<Pool>(&scenario);
        let config     = ts::take_shared<PoolConfig>(&scenario);
        let keeper_cap = ts::take_from_sender<KeeperCap>(&scenario);
        pool::distribute(&mut p, &config, &keeper_cap, ts::ctx(&mut scenario));
        assert!(pool::is_distributed(&p));
        ts::return_shared(p);
        ts::return_shared(config);
        ts::return_to_sender(&scenario, keeper_cap);
    };

    ts::end(scenario);
}
