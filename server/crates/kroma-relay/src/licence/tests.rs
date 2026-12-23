use kroma_pass::Identity;
use tokio::time::Instant;

use super::*;

const NOON: u64 = 1_800_000_000;

fn pass(iat: u64, bps: Option<u64>) -> Pass {
    Pass {
        lic: "one".into(),
        srv: Identity::from_seed(&[3; 32]).unwrap().public(),
        iat,
        exp: iat + A_DAY,
        bps,
        hosts: vec![],
    }
}

fn limit(bps: Option<u64>, blocked: bool) -> Limit {
    Limit {
        lic: "one".into(),
        bps,
        blocked,
    }
}

async fn time_for(licence: &Licence, bytes: usize) -> Duration {
    let started = Instant::now();
    for _ in 0..bytes / 100_000 {
        licence.turn().await;
        licence.carried(100_000);
    }
    started.elapsed()
}

#[tokio::test(start_paused = true)]
async fn every_connection_of_a_licence_shares_its_speed() {
    let licences = Licences::default();
    let one = licences.of(&pass(NOON, Some(80_000_000)));
    let other = licences.of(&pass(NOON, Some(80_000_000)));

    let (first, second) = tokio::join!(time_for(&one, 55_000_000), time_for(&other, 55_000_000));

    assert!(first.max(second).as_secs_f64() > 9.9);
    assert!(first.max(second).as_secs_f64() < 10.1);
}

#[tokio::test(start_paused = true)]
async fn a_licence_without_a_limit_never_waits() {
    let licence = Licences::default().of(&pass(NOON, None));

    assert_eq!(time_for(&licence, 1_000_000_000).await, Duration::ZERO);
}

#[tokio::test(start_paused = true)]
async fn an_answer_to_a_report_slows_down_what_is_already_open() {
    let licences = Licences::default();
    let licence = licences.of(&pass(NOON, None));

    licences.apply(&[limit(Some(8_000_000), false)], NOON + 60);
    let again = licences.of(&pass(NOON, None));

    assert!(time_for(&licence, 11_000_000).await.as_secs_f64() > 9.8);
    assert!(Arc::ptr_eq(&licence, &again));
}

#[tokio::test]
async fn a_block_ends_what_is_open_and_a_later_pass_lifts_it() {
    let licences = Licences::default();
    let licence = licences.of(&pass(NOON, None));

    licences.apply(&[limit(None, true)], NOON + 60);

    licence.blocked().await;
    assert!(licences.of(&pass(NOON, None)).is_blocked());
    assert!(licences.of(&pass(NOON + 60, None)).is_blocked());
    assert!(!licences.of(&pass(NOON + 61, None)).is_blocked());
}

#[test]
fn bytes_are_reported_once_and_a_quiet_licence_not_at_all() {
    let licences = Licences::default();
    let licence = licences.of(&pass(NOON, None));
    licence.carried(700);
    licence.carried(300);

    let used = licences.used();

    assert_eq!(
        used,
        [Used {
            lic: "one".into(),
            bytes: 1000
        }]
    );
    assert!(licences.used().is_empty());
}

#[test]
fn a_single_byte_is_reported() {
    let licences = Licences::default();
    licences.of(&pass(NOON, None)).carried(1);

    assert_eq!(licences.used().len(), 1);
}

#[test]
fn a_licence_is_forgotten_a_day_after_the_last_word_once_nothing_is_open_or_owed() {
    let licences = Licences::default();
    let tomorrow = NOON + A_DAY + 1;
    let known = || held(&licences.0).len();

    let licence = licences.of(&pass(NOON, None));
    licences.forget_the_gone(tomorrow);
    assert_eq!(known(), 1, "a connection is open");

    licence.carried(1);
    drop(licence);
    licences.forget_the_gone(tomorrow);
    assert_eq!(known(), 1, "its bytes are not reported yet");

    licences.used();
    licences.forget_the_gone(NOON + 60);
    assert_eq!(known(), 1, "the last word is from today");

    licences.forget_the_gone(tomorrow);
    assert_eq!(known(), 0);
}

#[test]
fn an_answer_about_a_licence_nobody_uses_is_ignored() {
    let licences = Licences::default();

    licences.apply(&[limit(None, true)], NOON);

    assert!(held(&licences.0).is_empty());
}
