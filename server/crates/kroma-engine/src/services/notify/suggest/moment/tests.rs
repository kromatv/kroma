use super::*;

const TODAY: i64 = 20_000 * DAY;

fn at(day: i64, hour: i64, minute: i64) -> i64 {
    TODAY + day * DAY + hour * HOUR + minute * 60
}

fn told(at: i64) -> Suggested {
    Suggested {
        user_id: "ann".into(),
        title_id: "heat".into(),
        at,
    }
}

fn told_at_hour(starts: &[i64]) -> Vec<i64> {
    (0..24)
        .filter(|hour| is_near(starts, at(0, *hour, 5)))
        .collect()
}

#[test]
fn a_viewer_who_sits_down_around_nine_is_told_at_eight() {
    let starts = [
        at(-9, 21, 10),
        at(-6, 20, 40),
        at(-4, 21, 0),
        at(-2, 22, 5),
        at(-1, 21, 59),
    ];

    assert_eq!(told_at_hour(&starts), [20]);
}

#[test]
fn episodes_watched_in_a_row_are_one_sitting() {
    let evening = |day: i64| {
        [
            at(day, 19, 0),
            at(day, 20, 0),
            at(day, 21, 0),
            at(day, 22, 0),
        ]
    };
    let three: Vec<i64> = [-4, -3, -2].into_iter().flat_map(evening).collect();
    let four: Vec<i64> = [-4, -3, -2, -1].into_iter().flat_map(evening).collect();

    assert_eq!(told_at_hour(&three), Vec::<i64>::new());
    assert_eq!(told_at_hour(&four), [18]);
}

#[test]
fn an_hour_around_midnight_is_as_usual_as_any_other() {
    let starts = [
        at(-6, 23, 30),
        at(-5, 23, 45),
        at(-3, 0, 10),
        at(-2, 0, 20),
        at(-1, 0, 5),
    ];

    assert_eq!(told_at_hour(&starts), [23]);
}

#[test]
fn of_two_hours_as_usual_as_each_other_the_first_of_the_day_is_taken() {
    let starts = [at(-4, 9, 0), at(-3, 20, 0), at(-2, 9, 0), at(-1, 20, 0)];

    assert_eq!(told_at_hour(&starts), [8]);
}

#[test]
fn only_the_latest_twenty_sittings_say_what_is_usual() {
    let before = (-60..-20).map(|day| at(day, 21, 0));
    let since = (-20..0).map(|day| at(day, 8, 0));

    assert_eq!(told_at_hour(&before.chain(since).collect::<Vec<_>>()), [7]);
}

#[test]
fn the_next_title_waits_a_week_and_twice_as_long_for_each_one_left_alone() {
    let last = at(0, 20, 5);
    let first_day = |suggested: &[Suggested], followed: &[i64]| {
        (0..100).find(|day| {
            is_rested(
                suggested,
                |one| followed.contains(&one.at),
                last + day * DAY - 60,
            )
        })
    };
    let four: Vec<Suggested> = (0..4)
        .rev()
        .map(|back| told(last - back * 60 * DAY))
        .collect();
    let older = last - 60 * DAY;

    assert_eq!(first_day(&[], &[]), Some(0));
    assert_eq!(first_day(&four, &[last]), Some(7));
    assert_eq!(first_day(&four, &[older]), Some(14));
    assert_eq!(first_day(&four[1..], &[older - 60 * DAY]), Some(28));
    assert_eq!(first_day(&four, &[]), Some(56));
}
