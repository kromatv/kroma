use super::*;
use crate::services::fingerprint::test_support::print;
use crate::services::markers::test_support::spliced;

const ITEM_S: f32 = 0.125;
const INTRO: Rules = Rules {
    min_len_s: 15.0,
    max_len_s: 120.0,
    latest_start_s: 400.0,
    min_support: 1,
};

fn season_with_theme_after(cold_opens: &[usize], theme_items: usize) -> Vec<Vec<u32>> {
    let theme = print(theme_items, 99);
    cold_opens
        .iter()
        .enumerate()
        .map(|(n, &cold)| spliced(&[&print(cold, n as u32), &theme, &print(600, 50 + n as u32)]))
        .collect()
}

fn segments(windows: &[Vec<u32>], rules: Rules) -> Vec<Option<Pick>> {
    let refs: Vec<&[u32]> = windows.iter().map(Vec::as_slice).collect();
    shared_segments(&refs, ITEM_S, rules)
}

#[test]
fn each_episode_gets_the_theme_at_its_own_place() {
    let season = season_with_theme_after(&[80, 240, 400, 560], 480);

    let picks = segments(&season, INTRO);

    let starts: Vec<f32> = picks.iter().map(|p| p.unwrap().start_s).collect();
    for (got, cold) in starts.iter().zip([80, 240, 400, 560]) {
        assert!((got - cold as f32 * ITEM_S).abs() <= 0.5, "{starts:?}");
    }
    assert!(picks.iter().all(|p| p.unwrap().support == 3), "{picks:?}");
}

#[test]
fn a_segment_fewer_siblings_share_than_required_is_no_marker() {
    let season = season_with_theme_after(&[80, 240], 480);

    let picks = segments(
        &season,
        Rules {
            min_support: 2,
            ..INTRO
        },
    );

    assert_eq!(picks, vec![None, None]);
}

#[test]
fn a_segment_longer_than_a_title_sequence_can_be_is_no_intro() {
    let season = season_with_theme_after(&[80, 240, 400], 1200);

    let picks = segments(&season, INTRO);

    assert_eq!(picks, vec![None, None, None]);
}

#[test]
fn a_segment_starting_past_the_latest_start_is_no_intro() {
    let season = season_with_theme_after(&[80, 240, 400], 480);

    let picks = segments(
        &season,
        Rules {
            latest_start_s: 20.0,
            ..INTRO
        },
    );

    let found: Vec<bool> = picks.iter().map(Option::is_some).collect();
    assert_eq!(found, vec![true, false, false]);
}

#[test]
fn the_longer_of_two_segments_every_sibling_shares_wins() {
    let sting = print(160, 98);
    let theme = print(480, 99);
    let season: Vec<Vec<u32>> = [200usize, 330, 470]
        .iter()
        .enumerate()
        .map(|(n, &cold)| spliced(&[&sting, &print(cold, n as u32), &theme]))
        .collect();

    let picks = segments(&season, INTRO);

    assert!(
        (picks[0].unwrap().start_s - 360.0 * ITEM_S).abs() <= 0.5,
        "{picks:?}"
    );
    assert!(
        (picks[2].unwrap().start_s - 630.0 * ITEM_S).abs() <= 0.5,
        "{picks:?}"
    );
}

#[test]
fn a_title_sequence_cut_to_two_lengths_is_found_whole_in_every_episode() {
    let (opening, extra, rest) = (print(144, 97), print(56, 96), print(640, 99));
    let season: Vec<Vec<u32>> = (0..9u32)
        .map(|n| {
            let cut: &[u32] = if n % 2 == 0 { &[] } else { &extra };
            spliced(&[&print(40, n), &opening, cut, &rest, &print(400, 50 + n)])
        })
        .collect();

    let picks = segments(&season, INTRO);

    for (n, pick) in picks.iter().enumerate() {
        let pick = pick.unwrap();
        let whole = if n % 2 == 0 { 784.0 } else { 840.0 } * ITEM_S;
        assert!((pick.start_s - 40.0 * ITEM_S).abs() <= 0.5, "{n}: {pick:?}");
        assert!(
            (pick.end_s - pick.start_s - whole).abs() <= 1.0,
            "{n}: {pick:?}"
        );
    }
}

fn heard(partner: usize, span: (f32, f32)) -> Candidate {
    Candidate { span, partner }
}

#[test]
fn a_theme_whose_start_each_sibling_hears_a_little_differently_beats_the_logo() {
    let logo = (1..10).map(|p| heard(p, (0.0, 18.0)));
    let theme = (1..10).map(|p| heard(p, (220.0 + p as f32 * 0.75, 281.0)));
    let candidates: Vec<Candidate> = logo.chain(theme).collect();

    let pick = choose(&candidates, INTRO).unwrap();

    assert!((pick.start_s - 223.75).abs() <= 0.8, "{pick:?}");
    assert_eq!(pick.support, 9, "{pick:?}");
}

#[test]
fn of_two_segments_as_many_siblings_share_the_longer_wins_wherever_it_is() {
    let early = (0.0, 60.0);
    let late = (200.0, 230.0);
    let candidates = [
        heard(1, early),
        heard(2, early),
        heard(1, late),
        heard(2, late),
    ];

    let pick = choose(&candidates, INTRO).unwrap();

    assert_eq!((pick.start_s, pick.end_s), early);
}

#[test]
fn a_lone_episode_has_no_sibling_to_agree_with() {
    let season = season_with_theme_after(&[80], 480);

    let picks = segments(&season, INTRO);

    assert_eq!(picks, vec![None]);
}

#[test]
fn a_segment_fits_up_to_every_limit_its_rules_name() {
    let rules = Rules {
        min_len_s: 15.0,
        max_len_s: 125.0,
        latest_start_s: 300.0,
        min_support: 1,
    };

    for span in [(300.0, 315.0), (0.0, 125.0)] {
        assert!(fits(span, rules), "{span:?}");
    }
    for span in [(301.0, 320.0), (0.0, 14.0), (0.0, 126.0)] {
        assert!(!fits(span, rules), "{span:?}");
    }
}

#[test]
fn two_spans_are_one_segment_when_they_share_half_of_what_they_cover() {
    assert!(same_segment((0.0, 10.0), (5.0, 10.0)));
    assert!(!same_segment((0.0, 10.0), (5.0, 11.0)));
    assert!(!same_segment((0.0, 10.0), (10.0, 20.0)));
    assert!(!same_segment((5.0, 5.0), (5.0, 5.0)));
}
