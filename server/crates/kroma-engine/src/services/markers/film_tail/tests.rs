use super::*;

const SCENE: FrameStats = FrameStats {
    dark: 0.1,
    edges: 0.1,
};
const TEXT: FrameStats = FrameStats {
    dark: 0.9,
    edges: 0.1,
};
const FAINT: FrameStats = FrameStats {
    dark: 0.95,
    edges: 0.005,
};
const NIGHT: FrameStats = FrameStats {
    dark: 0.9,
    edges: 0.0,
};
const BLACK: FrameStats = FrameStats {
    dark: 1.0,
    edges: 0.0,
};

fn tail(parts: &[(usize, FrameStats)]) -> FilmTail {
    let frames: Vec<FrameStats> = parts
        .iter()
        .flat_map(|&(n, f)| std::iter::repeat_n(f, n))
        .collect();
    FilmTail {
        start_ms: 0,
        end_ms: frames.len() as u64 * 1000,
        frames,
    }
}

fn cut(starts: &[u64], titled: Option<(u64, u64)>, alone: Option<(u64, u64)>) -> ChapterCut {
    ChapterCut {
        starts: starts.to_vec(),
        titled,
        alone,
    }
}

#[test]
fn the_picture_puts_the_credits_where_the_roll_of_text_begins() {
    let film = tail(&[(600, SCENE), (400, TEXT)]);

    assert_eq!(film.credits_ms(), Some(600_000));
}

#[test]
fn faint_text_on_the_dark_stretch_the_file_ends_on_is_read_as_the_credits() {
    let film = tail(&[(600, SCENE), (300, FAINT)]);

    assert_eq!(film.credits_ms(), Some(600_000));
}

#[test]
fn a_dark_ending_with_no_text_a_short_one_or_a_lit_one_is_not_the_credits() {
    let night = tail(&[(600, SCENE), (300, NIGHT)]);
    let short = tail(&[(900, SCENE), (40, FAINT)]);
    let lit = tail(&[(600, SCENE), (300, FAINT), (130, SCENE)]);

    assert_eq!(night.credits_ms(), None);
    assert_eq!(short.credits_ms(), None);
    assert_eq!(lit.credits_ms(), None);
}

#[test]
fn a_few_lit_seconds_stay_inside_the_dark_stretch_and_a_longer_scene_ends_it() {
    let brief = tail(&[(500, SCENE), (100, FAINT), (8, SCENE), (200, FAINT)]);
    let longer = tail(&[(500, SCENE), (100, FAINT), (9, SCENE), (200, FAINT)]);

    assert_eq!(brief.credits_ms(), Some(500_000));
    assert_eq!(longer.credits_ms(), Some(609_000));
}

#[test]
fn a_titled_credits_chapter_near_the_picture_wins_as_the_authored_source() {
    let film = tail(&[(6000, SCENE), (1200, TEXT)]);

    let found = film.credits_with(&cut(&[], Some((5_950_000, 7_100_000)), None));

    assert_eq!(found, Some((5_950_000, 7_100_000, "chapters")));
}

#[test]
fn a_chapter_that_opens_on_the_last_scene_loses_to_the_picture_however_close() {
    let film = tail(&[(6000, SCENE), (1200, TEXT)]);
    let last = Some((5_950_000, 7_200_000));

    let found = film.credits_with(&cut(&[5_400_000, 5_950_000], None, last));

    assert_eq!(found, Some((6_000_000, 7_200_000, "video")));
}

#[test]
fn a_chapter_that_opens_the_dark_before_a_late_roll_wins_and_the_nearest_one_counts() {
    let film = tail(&[(5700, SCENE), (300, BLACK), (1200, TEXT)]);

    let one = film.credits_with(&cut(&[5_000_000, 5_700_000], None, None));
    let two = film.credits_with(&cut(&[5_700_000, 5_900_000], None, None));

    assert_eq!(one, Some((5_700_000, 7_200_000, "chapters")));
    assert_eq!(two, Some((5_900_000, 7_200_000, "chapters")));
}

#[test]
fn a_dark_titled_chapter_after_the_start_of_the_dark_stretch_still_counts() {
    let film = tail(&[(5000, SCENE), (2200, FAINT)]);

    let titled = film.credits_with(&cut(&[5_200_000], Some((5_200_000, 7_200_000)), None));
    let untitled = film.credits_with(&cut(&[5_200_000], None, None));

    assert_eq!(titled, Some((5_200_000, 7_200_000, "chapters")));
    assert_eq!(untitled, Some((5_000_000, 7_200_000, "video")));
}

#[test]
fn with_nothing_in_the_picture_the_chapters_alone_decide() {
    let film = tail(&[(1200, SCENE)]);

    let kept = film.credits_with(&cut(&[900_000], None, Some((900_000, 1_200_000))));
    let none = film.credits_with(&cut(&[900_000], None, None));

    assert_eq!(kept, Some((900_000, 1_200_000, "chapters")));
    assert_eq!(none, None);
}

#[test]
fn the_dark_stretch_a_film_ends_on_is_a_minute_long_a_fifth_of_it_text_and_near_the_end() {
    let start = |parts: &[(usize, FrameStats)]| tail(parts).credits_ms();

    assert_eq!(start(&[(60, FAINT)]), Some(0));
    assert_eq!(start(&[(59, FAINT)]), None);
    assert_eq!(start(&[(60, FAINT), (120, SCENE)]), Some(0));
    assert_eq!(start(&[(60, FAINT), (121, SCENE)]), None);
    assert_eq!(start(&[(48, NIGHT), (12, FAINT)]), Some(0));
    assert_eq!(start(&[(49, NIGHT), (11, FAINT)]), None);
    assert_eq!(start(&[(30, FAINT), (8, SCENE), (30, FAINT)]), Some(0));
    assert_eq!(start(&[(30, FAINT), (9, SCENE), (30, FAINT)]), None);
}

fn source(tail: &FilmTail, starts: &[u64], titled: Option<u64>) -> (u64, &'static str) {
    let cut = cut(starts, titled.map(|start| (start, tail.end_ms)), None);
    let (start, _, source) = tail.credits_with(&cut).unwrap();
    (start, source)
}

#[test]
fn a_chapter_titled_as_the_credits_stands_a_minute_and_a_half_from_the_roll() {
    let tail = tail(&[(200, SCENE), (100, TEXT)]);

    assert_eq!(source(&tail, &[], Some(110_000)), (110_000, "chapters"));
    assert_eq!(source(&tail, &[], Some(109_999)), (200_000, "video"));
}

#[test]
fn a_chapter_opens_the_credits_when_its_first_minute_is_mostly_dark() {
    let tail = tail(&[(200, SCENE), (100, TEXT)]);

    for start in [176_000, 230_000] {
        assert_eq!(source(&tail, &[start], None), (start, "chapters"));
    }
    for start in [175_000, 230_001] {
        assert_eq!(source(&tail, &[start], None), (200_000, "video"), "{start}");
    }
}

#[test]
fn a_chapter_half_a_minute_before_the_roll_opens_it_whatever_lies_between() {
    let tail = tail(&[(169, SCENE), (7, NIGHT), (24, SCENE), (100, TEXT)]);

    assert_eq!(source(&tail, &[170_000], None), (170_000, "chapters"));
    assert_eq!(source(&tail, &[169_000], None), (200_000, "video"));
}

#[test]
fn a_frame_as_dark_and_as_textured_as_the_limits_counts() {
    let faintest = FrameStats {
        dark: MIN_DARK,
        edges: MIN_TEXTURE,
    };

    assert_eq!(tail(&[(60, faintest)]).credits_ms(), Some(0));
}

#[test]
fn a_chapter_well_before_the_roll_opens_it_when_seven_tenths_of_the_way_there_are_dark() {
    let after = |lit: usize| {
        let tail = tail(&[
            (100, SCENE),
            (60, NIGHT),
            (lit, SCENE),
            (40 - lit, NIGHT),
            (100, TEXT),
        ]);
        source(&tail, &[100_000], None)
    };

    assert_eq!(after(30), (100_000, "chapters"));
    assert_eq!(after(31), (200_000, "video"));
}

#[test]
fn a_chapter_that_starts_before_what_was_read_backs_nothing() {
    let read = FilmTail {
        start_ms: 100_000,
        end_ms: 200_000,
        ..tail(&[(100, TEXT)])
    };

    assert_eq!(source(&read, &[100_000], None), (100_000, "chapters"));
    assert_eq!(source(&read, &[99_999], None), (100_000, "video"));
}
