use super::Vtt;

fn written(lines: &[((i64, Option<i64>), &str)]) -> Option<String> {
    let mut file = Vtt::default();
    for (times, said) in lines {
        file.add(*times, (*said).to_owned());
    }
    file.finish()
}

#[test]
fn a_line_is_written_with_its_two_times() {
    let file = written(&[
        ((1_500, Some(2_000)), "one"),
        ((3_661_001, Some(3_662_000)), "two\nlines"),
    ]);

    let expected =
        "WEBVTT\n\n00:01.500 --> 00:02.000\none\n\n01:01:01.001 --> 01:01:02.000\ntwo\nlines\n";
    assert_eq!(file.as_deref(), Some(expected));
}

#[test]
fn a_line_without_an_end_stays_until_the_next_and_not_for_long() {
    let file = written(&[
        ((1_000, None), "one"),
        ((2_000, None), "two"),
        ((60_000, None), "three"),
    ]);

    let file = file.expect("a file");
    let times: Vec<&str> = file.lines().filter(|line| line.contains("-->")).collect();
    assert_eq!(
        times,
        [
            "00:01.000 --> 00:02.000",
            "00:02.000 --> 00:07.000",
            "01:00.000 --> 01:05.000"
        ]
    );
}

#[test]
fn an_empty_line_ends_the_one_before_it() {
    let file = written(&[((1_000, None), "one"), ((1_250, Some(9_000)), "")]);

    assert!(file.is_some_and(|file| file.ends_with("00:01.000 --> 00:01.250\none\n")));
}

#[test]
fn a_line_that_ends_before_it_begins_is_left_out() {
    let nothing = [
        written(&[]),
        written(&[((2_000, Some(1_000)), "one")]),
        written(&[((-2_000, Some(-1_000)), "one")]),
        written(&[((2_000, Some(2_000)), "one")]),
    ];

    assert_eq!(nothing, [None, None, None, None]);
}

#[test]
fn a_line_that_begins_before_the_film_is_heard_from_its_start() {
    let file = written(&[((-500, Some(1_000)), "one")]);

    assert!(file.is_some_and(|file| file.contains("00:00.000 --> 00:01.000")));
}
