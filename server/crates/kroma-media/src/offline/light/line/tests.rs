use super::*;

/// A line that carried so many megabits, a second's worth `times` over: how long the phone
/// kept each waiting, of the seconds that went by.
fn carried(line: &Line, times: usize, (megabits, waited, since): (f64, f64, f64)) -> Flow {
    let times_of = [waited, since].map(Duration::from_secs_f64);
    for _ in 0..times {
        line.change(|line| line.takes(megabits, times_of));
    }
    line.flow().expect("a phone that takes it")
}

fn waits(line: &Line) {
    line.change(|line| line.filling = Some(0.0));
}

#[test]
fn a_line_says_how_fast_it_is_once_the_way_to_the_phone_is_full() {
    let line = Line::default();

    let filling = carried(&line, 10, (10.0, 0.0, 0.01));
    let full = carried(&line, 10, (10.0, 0.5, 0.5));

    assert_eq!(filling, Flow { sent: 100.0, each_second: 0.0 });
    assert_eq!(full.sent, 200.0);
    assert!((full.each_second - 20.0).abs() < 1.0, "{full:?}");
}

#[test]
fn a_line_nothing_fills_is_as_fast_as_what_goes_out() {
    let line = Line::default();

    let flow = carried(&line, 40, (10.0, 0.001, 0.02));

    assert!((flow.each_second - 500.0).abs() < 1.0, "{flow:?}");
}

#[test]
fn a_line_that_slowed_down_is_known_as_a_slow_one_within_a_minute() {
    let line = Line::default();

    let fast = carried(&line, 60, (80.0, 1.0, 1.0));
    let slow = carried(&line, 60, (8.0, 1.0, 1.0));

    assert!((fast.each_second - 80.0).abs() < 1.0, "{fast:?}");
    assert!((8.0..13.0).contains(&slow.each_second), "{slow:?}");
}

#[test]
fn a_phone_that_waits_is_not_taken_for_a_slow_one() {
    let line = Line::default();
    let known = carried(&line, 30, (8.0, 1.0, 1.0));

    let now = (0..60).fold(known, |_, _| {
        waits(&line);
        carried(&line, 1, (40.0, 0.0, 1.0))
    });

    assert!((known.each_second - 8.0).abs() < 1.0, "{known:?}");
    assert!((45.0..51.0).contains(&now.each_second), "{now:?}");
}

#[test]
fn a_phone_that_went_away_leaves_no_line_behind() {
    let interest = Interest::in_film("film.mkv".into());
    let mut taker = interest.follow();

    let before = interest.flow();
    taker.asks();
    taker.handed(1_000_000);
    let while_it_takes = interest.flow();
    taker.asks();
    let once_it_took = interest.flow();
    drop(taker);

    assert_eq!([before, interest.flow()], [None, None]);
    assert_eq!(while_it_takes, Some(Flow { sent: 0.0, each_second: 0.0 }));
    assert_eq!(once_it_took.map(|flow| flow.sent), Some(8.0));
}
