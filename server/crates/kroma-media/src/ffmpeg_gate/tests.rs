use super::host::Memory;
use super::*;

fn inner(capacity: usize, reserved: usize) -> Inner {
    Inner {
        reserved,
        ..Inner::new(capacity)
    }
}

fn host(total_mib: u64, available_mib: u64, swap: Swap) -> Option<Reading> {
    Some(Reading {
        memory: Memory {
            total: total_mib * MIB,
            available: available_mib * MIB,
        },
        swap,
    })
}

fn tile_4k() -> Footprint {
    Footprint::decoding(None)
}

#[test]
fn an_unreserved_box_spends_its_whole_budget() {
    assert_eq!(inner(7, 0).effective(Instant::now()), 7);
}

#[test]
fn a_reservation_leaves_background_work_one_pass_at_a_time() {
    assert_eq!(inner(7, 1).effective(Instant::now()), 1);
}

#[test]
fn two_viewers_do_not_take_the_box_away_twice_over() {
    assert_eq!(inner(7, 2).effective(Instant::now()), 1);
}

#[test]
fn a_lease_leaves_background_work_one_pass_at_a_time() {
    let now = Instant::now();
    let mut gate = inner(7, 0);

    gate.lease_until(now + Duration::from_secs(30));

    assert_eq!(gate.effective(now), 1);
}

#[test]
fn a_lease_that_ran_out_gives_the_whole_budget_back() {
    let now = Instant::now();
    let mut gate = inner(7, 0);

    gate.lease_until(now + Duration::from_secs(30));

    assert_eq!(gate.effective(now + Duration::from_secs(31)), 7);
}

#[test]
fn a_shorter_lease_never_cuts_a_longer_one_short() {
    let now = Instant::now();
    let mut gate = inner(7, 0);

    gate.lease_until(now + Duration::from_secs(30));
    gate.lease_until(now + Duration::from_secs(5));

    assert_eq!(gate.effective(now + Duration::from_secs(10)), 1);
}

#[test]
fn the_floor_never_hands_out_more_than_the_operator_allowed() {
    assert_eq!(inner(1, 1).effective(Instant::now()), 1);
}

#[test]
fn an_operator_asking_for_more_than_the_box_allows_gets_the_ceiling() {
    assert_eq!(capacity_from(4), 4);
    assert_eq!(capacity_from(99), 32);
}

#[test]
fn a_setting_of_zero_leaves_the_box_to_size_itself() {
    assert_eq!(capacity_from(0), auto_capacity());
    assert_eq!(capacity_from(-1), auto_capacity());
}

#[test]
fn a_pass_that_fits_beside_the_reserve_starts() {
    let gate = inner(3, 0);

    let verdict = gate.fits(tile_4k(), host(3776, 1024, Swap::Calm));

    assert_eq!(verdict, Ok(()));
}

#[test]
fn a_pass_that_would_eat_into_the_reserve_waits() {
    let gate = inner(3, 0);

    let verdict = gate.fits(tile_4k(), host(3776, 440, Swap::Calm));

    assert_eq!(
        verdict,
        Err(Hold::Short {
            need: tile_4k().bytes(),
            room: 184 * MIB,
        })
    );
}

#[test]
fn the_passes_already_running_count_against_the_room_left() {
    let mut gate = inner(3, 0);
    gate.in_use = 1;
    gate.committed = tile_4k().bytes();

    let verdict = gate.fits(tile_4k(), host(3776, 700, Swap::Calm));

    assert!(matches!(verdict, Err(Hold::Short { .. })));
}

#[test]
fn a_light_pass_still_starts_beside_a_heavy_one_on_a_small_box() {
    let mut gate = inner(3, 0);
    gate.in_use = 1;
    gate.committed = tile_4k().bytes();

    let verdict = gate.fits(Footprint::LIGHT, host(3776, 700, Swap::Calm));

    assert_eq!(verdict, Ok(()));
}

#[test]
fn a_host_swapping_memory_back_in_starts_nothing() {
    let gate = inner(3, 0);

    let verdict = gate.fits(Footprint::LIGHT, host(16_384, 8_192, Swap::Swapping(1000)));

    assert_eq!(verdict, Err(Hold::Swapping(1000)));
}

#[test]
fn a_host_whose_swap_rate_is_not_measured_yet_waits_for_a_sample() {
    let gate = inner(3, 0);

    let verdict = gate.fits(Footprint::LIGHT, host(16_384, 8_192, Swap::Unmeasured));

    assert_eq!(verdict, Err(Hold::Unmeasured));
}

#[test]
fn a_host_that_publishes_no_memory_figures_is_held_to_the_count_alone() {
    let gate = inner(3, 0);

    let verdict = gate.fits(tile_4k(), None);

    assert_eq!(verdict, Ok(()));
}

#[test]
fn a_gate_with_every_slot_taken_admits_nobody() {
    let mut gate = inner(1, 0);
    gate.in_use = 1;

    let admitted = gate.try_admit(Footprint::LIGHT, Instant::now());

    assert!(!admitted);
    assert_eq!((gate.in_use, gate.committed), (1, 0));
}

#[test]
fn a_box_short_of_memory_is_reported_once_and_then_every_five_minutes() {
    let now = Instant::now();
    let mut gate = inner(3, 0);
    let short = Hold::Short { need: MIB, room: 0 };

    gate.report(short, now);
    let first = gate.warned;
    gate.report(Hold::Swapping(1000), now + Duration::from_secs(299));
    let held_back = gate.warned;
    gate.report(Hold::Swapping(1000), now + Duration::from_secs(300));
    let again = gate.warned;

    assert_eq!(first, Some(now));
    assert_eq!(held_back, Some(now));
    assert_eq!(again, Some(now + Duration::from_secs(300)));
}

#[test]
fn a_pass_waiting_its_turn_is_not_worth_a_warning() {
    let mut gate = inner(3, 0);

    gate.report(Hold::Busy, Instant::now());
    gate.report(Hold::Unmeasured, Instant::now());

    assert_eq!(gate.warned, None);
}

#[test]
fn a_viewer_waiting_on_the_box_holds_the_whole_process_to_one_pass() {
    let held = reserve();
    let reserved = gate().inner.lock().unwrap().effective(Instant::now());
    drop(held);

    lease(Duration::from_millis(200));
    let leased = gate().inner.lock().unwrap().effective(Instant::now());

    assert_eq!((reserved, leased), (1, 1));
}

#[cfg(target_os = "linux")]
#[test]
fn a_job_nobody_watches_runs_behind_playback() {
    let mut niceness = std::process::Command::new("nice");

    behind_playback(&mut niceness);
    let printed = niceness.output().unwrap().stdout;

    assert_eq!(printed, b"10\n");
}

#[test]
fn a_light_pass_is_never_too_much_for_the_host() {
    assert!(could_hold(Footprint::LIGHT));
}
