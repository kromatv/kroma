use super::fixtures::{finished, plain, plenty, Page, DAY, NOW};
use crate::db::{Engagement, TitleFacts};
use crate::domain::playback::Reaction;
use crate::services::reco::catalog::test_support::series;
use crate::services::reco::genre::COMEDY;
use crate::test_support;

const SINCE: i64 = NOW - 21 * DAY;

fn stamp(at: i64) -> String {
    let at = time::OffsetDateTime::from_unix_timestamp(at).unwrap();
    at.format(&time::format_description::well_known::Rfc3339)
        .unwrap()
}

fn show(page: &Page, id: &str, added: &[i64]) {
    let first = format!("{id}-e1");
    test_support::seed_show_episode(&page.state, id, &first);
    page.state.sql(&format!(
        "UPDATE items SET added_at = '{}' WHERE id = '{first}'",
        stamp(added[0])
    ));
    for (number, at) in added.iter().enumerate().skip(1) {
        page.state.sql(&format!(
            "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
             VALUES ('{id}-e{0}','episode','E','mkv','lib-shows','{id}',2,{0},'{1}')",
            number + 1,
            stamp(*at)
        ));
    }
}

#[test]
fn a_show_gained_episodes_when_it_was_there_before_and_says_which_one_or_how_many() {
    let page = Page::of(Vec::new());
    show(&page, "one", &[SINCE - 1, NOW - 3 * DAY]);
    show(&page, "two", &[SINCE - 1, NOW - 5 * DAY, NOW - 4 * DAY]);
    show(&page, "just arrived", &[SINCE, NOW - DAY]);

    let row = page.board().new_episodes().unwrap();

    assert_eq!(
        (row.ids, row.min),
        (vec!["one".to_string(), "two".to_string()], 1)
    );
    assert_eq!(row.notes["one"], "S2 · E2");
    assert_eq!(row.notes["two"], "2 new episodes");
}

#[test]
fn new_episodes_of_the_shows_a_viewer_follows_come_first() {
    let started = Engagement {
        started: 1,
        ..Engagement::default()
    };
    let listed = Engagement {
        listed: true,
        ..Engagement::default()
    };
    let page = Page::after(
        Vec::new(),
        [
            ("started", started),
            ("listed", listed),
            ("forgotten", Engagement::default()),
        ],
    );
    for (id, days) in [
        ("unknown", 1),
        ("forgotten", 2),
        ("started", 3),
        ("listed", 4),
    ] {
        show(&page, id, &[SINCE - 1, NOW - days * DAY]);
    }

    assert_eq!(
        page.board().new_episodes().unwrap().ids,
        ["started", "listed", "unknown", "forgotten"]
    );
}

#[test]
fn the_list_holds_what_was_saved_and_not_finished_the_latest_save_first() {
    let saved = |last_at: i64| Engagement {
        listed: true,
        last_at,
        ..Engagement::default()
    };
    let page = Page::after(
        plenty("m", 5),
        [
            ("m00", saved(NOW - DAY)),
            ("m01", saved(NOW)),
            (
                "m02",
                Engagement {
                    listed: true,
                    ..finished()
                },
            ),
            (
                "m03",
                Engagement {
                    started: 1,
                    last_at: NOW,
                    ..Engagement::default()
                },
            ),
            ("gone", saved(NOW)),
        ],
    );

    let row = page.board().saved().unwrap();

    assert_eq!(
        (row.ids, row.min),
        (vec!["m01".to_string(), "m00".to_string()], 2)
    );
}

#[test]
fn what_was_loved_four_months_ago_is_offered_again_the_best_first() {
    let long_ago = NOW - 120 * DAY - 1;
    let loved = |last_at: i64| Engagement {
        last_at,
        ..finished()
    };
    let rated = |id: &str, rating: f32| TitleFacts {
        rating: Some(rating),
        ..plain(id)
    };
    let titles = vec![
        rated("good", 6.0),
        rated("best", 9.0),
        rated("fresh", 9.0),
        rated("undated", 9.0),
        rated("left", 9.0),
        rated("never-ended", 9.0),
        series("sampled", &[COMEDY]),
    ];
    let page = Page::after(
        titles,
        [
            ("good", loved(long_ago)),
            ("best", loved(long_ago)),
            ("fresh", loved(long_ago + 1)),
            ("undated", loved(0)),
            (
                "left",
                Engagement {
                    started: 1,
                    furthest: 0.6,
                    last_at: long_ago,
                    ..Engagement::default()
                },
            ),
            ("sampled", loved(long_ago)),
            (
                "never-ended",
                Engagement {
                    reaction: Some(Reaction::Love),
                    last_at: long_ago,
                    ..Engagement::default()
                },
            ),
        ],
    );

    let row = page.board().again().unwrap();

    assert_eq!(
        (row.ids, row.min),
        (vec!["best".to_string(), "good".to_string()], 6)
    );
}

#[test]
fn a_ranked_row_needs_three_titles_and_the_shows_that_arrived_too() {
    let page = Page::of(Vec::new());

    assert_eq!(page.board().trending().unwrap().min, 3);
    assert_eq!(page.board().recent_shows().unwrap().min, 3);
}
