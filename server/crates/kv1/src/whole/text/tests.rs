use super::*;

const LASTING: u64 = 20_000;

fn line((from, to): (u64, u64), text: &str) -> Line {
    Line {
        from,
        to,
        text: text.to_owned(),
        styles: Vec::new(),
    }
}

fn track(lines: &[Line]) -> Track {
    Track::of(
        Text {
            language: Some("fre".to_owned()),
            lines: lines.to_vec(),
        },
        LASTING,
    )
}

fn sample(text: &str) -> Vec<u8> {
    [&(text.len() as u16).to_be_bytes(), text.as_bytes()].concat()
}

fn shown(track: &Track, edges: (u64, u64)) -> Vec<(u32, Vec<u8>)> {
    let (lines, bytes) = track.run(edges);
    let mut rest = &bytes[..];
    let each = lines.each.iter().map(|(lasting, len)| {
        let (one, after) = rest.split_at(*len as usize);
        rest = after;
        (*lasting, one.to_vec())
    });
    each.collect()
}

#[test]
fn nothing_is_shown_between_two_lines() {
    let track = track(&[line((1000, 2000), "One."), line((5000, 6000), "Two.")]);

    let shown = shown(&track, (0, 8000));

    let nothing = NOTHING.to_vec();
    let expected = [
        (1000, nothing.clone()),
        (1000, sample("One.")),
        (3000, nothing.clone()),
        (1000, sample("Two.")),
        (2000, nothing),
    ];
    assert_eq!(shown, expected);
}

#[test]
fn a_line_that_goes_on_past_a_part_is_whole_in_the_one_it_begins_in() {
    let track = track(&[line((3000, 5000), "Long."), line((6000, 7000), "Next.")]);

    let (first, second) = (shown(&track, (0, 4000)), shown(&track, (4000, 8000)));

    assert_eq!(first, [(3000, NOTHING.to_vec()), (2000, sample("Long."))]);
    assert_eq!(track.from((4000, 8000)), Some(5000));
    assert_eq!(second.iter().map(|(lasting, _)| lasting).sum::<u32>(), 3000);
}

#[test]
fn a_part_a_line_lasts_all_through_has_nothing_of_it() {
    let track = track(&[line((1000, 9000), "Very long.")]);

    assert_eq!(track.from((4000, 8000)), None);
    assert_eq!(track.run((4000, 8000)), (Lines::default(), Vec::new()));
}

#[test]
fn lines_shown_at_once_are_one_under_the_other() {
    let track = track(&[line((0, 3000), "One."), line((2000, 4000), "Two.")]);

    let shown = shown(&track, (0, 4000));

    let expected = [
        (2000, sample("One.")),
        (1000, sample("One.\nTwo.")),
        (1000, sample("Two.")),
    ];
    assert_eq!(shown, expected);
}

#[test]
fn letters_keep_their_style_when_a_line_moves_under_another() {
    let italic = Style {
        italic: true,
        ..Style::default()
    };
    let both = Style {
        bold: true,
        underlined: true,
        ..Style::default()
    };
    let second = Line {
        styles: vec![(0..2, italic), (2..3, both)],
        ..line((0, 1000), "ça!")
    };
    let track = track(&[line((0, 1000), "é"), second]);

    let shown = shown(&track, (0, 1000));

    let plain = sample("é\nça!");
    let [(_, bytes)] = &shown[..] else {
        panic!("one line")
    };
    let styles = &bytes[plain.len()..];
    assert_eq!(bytes[..plain.len()], plain);
    assert_eq!(styles[4..10], *b"styl\0\x02");
    assert_eq!(
        styles[10..22],
        [0, 2, 0, 4, 0, 1, 2, 16, 255, 255, 255, 255]
    );
    assert_eq!(styles[22..30], [0, 4, 0, 5, 0, 1, 5, 16]);
}

#[test]
fn a_line_ends_with_the_film_at_the_latest() {
    let lines = [
        line((19_000, 30_000), "Last."),
        line((25_000, 26_000), "Never shown."),
    ];

    let shown = shown(&track(&lines), (16_000, LASTING));

    assert_eq!(shown, [(3000, NOTHING.to_vec()), (1000, sample("Last."))]);
}

#[test]
fn text_is_never_longer_than_was_told() {
    let lines: Vec<Line> = (0..40)
        .map(|index| line((index * 450, index * 450 + 400), "Some words."))
        .collect();
    let track = track(&lines);

    let parts = 5;
    let runs = (0..parts).map(|part| track.run((part * 4000, (part + 1) * 4000)));
    let len: usize = runs
        .map(|(lines, bytes)| lines.each.len() * 8 + bytes.len())
        .sum();

    assert!(len <= track.longest(parts as usize), "{len}");
}

#[test]
fn a_language_that_is_not_three_letters_is_none() {
    let of = |language: Option<&str>| {
        let language = language.map(str::to_owned);
        Track::of(
            Text {
                language,
                lines: Vec::new(),
            },
            LASTING,
        )
        .language
    };

    assert_eq!(
        [of(Some("fre")), of(Some("en")), of(None)],
        [*b"fre", *b"und", *b"und"]
    );
}

#[test]
fn a_line_there_is_no_room_for_is_left_out() {
    let (long, other) = ("a".repeat(40_000), "b".repeat(40_000));
    let track = track(&[line((0, 1000), &long), line((0, 1000), &other)]);

    let shown = shown(&track, (0, 1000));

    assert!(shown == [(1000, sample(&long))]);
}
