use std::time::Duration;

use kroma_perf::Counted;

use super::{fetch_within, keep_in_memory, rest_after, room_on, AFTER_START, AT_ONCE, EVERY};
use crate::infra::image::{images_dir, put_beside_others};
use crate::state::SharedState;
use crate::test_support::test_state;

fn library_of(pictures: usize) -> SharedState {
    let state = test_state();
    let images = images_dir(&state.config.data_dir);
    std::fs::create_dir_all(&images).unwrap();
    for nth in 0..pictures {
        let picture = images.join(format!("{nth}.webp.w320.jpg"));
        std::fs::write(&picture, "ten bytes!").unwrap();
        put_beside_others(&state.config.data_dir, &picture);
    }
    state
}

fn batches_read() -> u64 {
    let jobs = kroma_perf::profiler()
        .overview(kroma_perf::Window::Hour)
        .jobs;
    let kept = jobs.iter().find(|job| job.name == "pictures.kept");
    kept.map_or(0, |job| job.spread.count)
}

#[tokio::test]
async fn as_many_pictures_are_fetched_as_there_is_room_for() {
    let state = library_of(AT_ONCE + 2);
    let data_dir = &state.config.data_dir;

    assert_eq!(fetch_within(data_dir, 0).await, 0);
    assert_eq!(fetch_within(data_dir, 25).await, 20);
    assert_eq!(
        fetch_within(data_dir, u64::MAX).await,
        10 * (AT_ONCE as u64 + 2)
    );
}

#[test]
fn half_of_what_the_machine_can_spare_is_used_and_nothing_where_it_does_not_say() {
    let machine = Counted {
        available_bytes: 1_000,
        ..Counted::default()
    };

    assert_eq!(room_on(Some(machine)), 500);
    assert_eq!(room_on(None), 0);
}

#[test]
fn the_disk_rests_three_times_as_long_as_it_was_kept_busy() {
    let took = Duration::from_millis(40);

    assert_eq!(rest_after(took), Duration::from_millis(120));
}

#[tokio::test(start_paused = true)]
async fn the_pictures_are_fetched_once_the_disks_are_quiet_and_again_every_hour() {
    let state = library_of(1);
    let before = batches_read();

    let keeping = keep_in_memory(&state);
    let kept_on = tokio::time::timeout(AFTER_START + EVERY * 2, keeping).await;

    assert!(kept_on.is_err());
    assert!(batches_read() >= before + 2);
}
