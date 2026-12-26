use super::*;

const LISTED: &[u8] = b"-readrate_initial_burst <seconds>  The initial amount of input";

#[test]
fn an_ffmpeg_without_a_burst_is_held_to_the_rate_from_the_start() {
    let pace = Pace::of(b"-readrate <speed>", b"ffmpeg version 5.1.6-0+deb12u1");

    assert_eq!(pace, Pace::Steady);
    assert_eq!(pace.args(), ["-readrate", "2.0"]);
}

#[test]
fn a_burst_is_asked_for_of_an_ffmpeg_that_has_one() {
    for version in [
        "6.1.1-3ubuntu5",
        "7.1.2",
        "8.1.3",
        "n8.1",
        "8.01",
        "N-121234-g0a1b2c3",
    ] {
        let named = format!("ffmpeg version {version} Copyright (c) 2000-2026");

        let pace = Pace::of(LISTED, named.as_bytes());

        assert_eq!(pace, Pace::Burst, "{version}");
    }
    assert_eq!(
        Pace::Burst.args(),
        ["-readrate", "2.0", "-readrate_initial_burst", "60"]
    );
}

#[test]
fn ffmpeg_8_0_is_told_to_make_up_the_burst_at_once() {
    for version in [
        "8.0",
        "8.0.1-3ubuntu2",
        "n8.0.1-55-gabcdef",
        "8.0-full_build",
    ] {
        let named = format!("ffmpeg version {version} Copyright (c) 2000-2025");

        let pace = Pace::of(LISTED, named.as_bytes());

        assert_eq!(pace, Pace::BurstMadeUp, "{version}");
        assert!(pace.args().ends_with(&["-readrate_catchup", "1000000000"]));
    }
}
