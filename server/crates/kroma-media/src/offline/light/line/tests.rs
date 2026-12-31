use super::*;

/// A line that carried so many megabits, a second's worth `times` over: how long the phone
/// kept each waiting, of the seconds that went by.
fn carried(line: &Line, times: usize, (megabits, waited, since): (f64, f64, f64)) -> Flow {
    let times_of = [waited, since].map(Duration::from_secs_f64);
    for _ in 0..times {
        line.change(|line| line.takes((0, megabits), times_of));
    }
    line.flow().expect("a phone that takes it")
}

fn joined() -> Line {
    let line = Line::default();
    line.change(|line| line.joins(0, 0.0));
    line
}

fn waits(line: &Line) {
    line.change(|line| line.lanes[0].filling = Some(0.0));
}

#[test]
fn a_line_says_how_fast_it_is_once_the_way_to_the_phone_is_full() {
    let line = joined();

    let filling = carried(&line, 10, (10.0, 0.0, 0.01));
    let full = carried(&line, 10, (10.0, 0.5, 0.5));

    assert_eq!(filling, Flow { sent: 100.0, each_second: 0.0 });
    assert_eq!(full.sent, 200.0);
    assert!((full.each_second - 20.0).abs() < 1.0, "{full:?}");
}

#[test]
fn a_line_nothing_fills_is_as_fast_as_what_goes_out() {
    let line = joined();

    let flow = carried(&line, 40, (10.0, 0.001, 0.02));

    assert!((flow.each_second - 500.0).abs() < 1.0, "{flow:?}");
}

#[test]
fn a_line_that_slowed_down_is_known_as_a_slow_one_within_a_minute() {
    let line = joined();

    let fast = carried(&line, 60, (80.0, 1.0, 1.0));
    let slow = carried(&line, 60, (8.0, 1.0, 1.0));

    assert!((fast.each_second - 80.0).abs() < 1.0, "{fast:?}");
    assert!((8.0..13.0).contains(&slow.each_second), "{slow:?}");
}

#[test]
fn a_phone_that_waits_is_not_taken_for_a_slow_one() {
    let line = joined();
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

#[test]
fn a_phone_that_takes_a_download_in_lanes_is_as_far_as_they_are_together() {
    let interest = Interest::in_film("film.mkv".into());
    let mut takers = [0, 1].map(|nth| {
        let mut taker = interest.follow();
        taker.is_on(Lane::new((nth, 2), 1 << 20).unwrap(), 500_000);
        taker
    });

    takers.iter_mut().for_each(Taker::asks);
    takers.iter_mut().for_each(|taker| taker.handed(1_000_000));
    takers.iter_mut().for_each(Taker::asks);
    let together = interest.flow();
    let [first, second] = takers;
    drop(first);
    let with_one_left = interest.flow();
    drop(second);

    assert_eq!(together.map(|flow| flow.sent), Some(24.0));
    assert_eq!(with_one_left.map(|flow| flow.sent), Some(24.0));
    assert_eq!(interest.flow(), None);
}

#[test]
fn a_phone_that_begins_again_before_it_was_missed_is_not_ahead_of_itself() {
    let interest = Interest::in_film("film.mkv".into());
    let mut before = interest.follow();
    before.asks();
    before.handed(2_000_000);
    before.asks();

    let mut after = interest.follow();
    after.asks();
    drop(before);
    after.handed(5_000_000);
    after.asks();

    assert_eq!(interest.flow(), Some(Flow { sent: 40.0, each_second: 0.0 }));
}

#[test]
fn lanes_side_by_side_make_one_line() {
    let line = Line::default();
    let a_quarter = |lane: usize| {
        line.change(|line| line.takes((lane, 10.0), [1.0, 0.25].map(Duration::from_secs_f64)));
    };

    (0..200).for_each(|nth| a_quarter(nth % 4));

    let flow = line.flow().unwrap();
    assert!((flow.each_second - 40.0).abs() < 1.0, "{flow:?}");
}

#[test]
fn a_line_is_not_known_by_some_of_its_lanes_while_another_waits() {
    let line = Line::default();
    let carries = |line: &mut Carried, lane| {
        line.takes((lane, 10.0), [1.0, 0.25].map(Duration::from_secs_f64));
    };

    line.change(|line| (0..4).for_each(|lane| line.joins(lane, 0.0)));
    (0..60).for_each(|nth| line.change(|line| carries(line, nth % 3)));
    let while_it_waits = line.flow().unwrap();
    line.change(|line| line.leaves(3));
    (0..60).for_each(|nth| line.change(|line| carries(line, nth % 3)));
    let once_it_is_gone = line.flow().unwrap();

    assert!((while_it_waits.each_second - 50.0).abs() < 1.0, "{while_it_waits:?}");
    assert!((once_it_is_gone.each_second - 40.0).abs() < 1.0, "{once_it_is_gone:?}");
}
