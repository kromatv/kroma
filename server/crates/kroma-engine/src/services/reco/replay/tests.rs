use super::*;

fn event(user: &str, title: &str, item: &str, at: i64, what: Viewing) -> ViewingEvent {
    ViewingEvent {
        user_id: user.into(),
        title: title.into(),
        item: item.into(),
        at,
        what,
    }
}

fn finished(user: &str, title: &str, at: i64) -> ViewingEvent {
    event(user, title, title, at, Viewing::Progress { finished: true, ratio: 1.0 })
}

#[test]
fn the_past_holds_only_what_the_viewer_did_before_the_cutoff() {
    let events = vec![
        finished("ana", "dune", 100),
        finished("ana", "arrival", 200),
        finished("bob", "heat", 50),
    ];

    let past = history_before(&events, "ana", 200);

    assert_eq!(past.keys().collect::<Vec<_>>(), ["dune"]);
    assert_eq!(past["dune"].finished, 1);
}

#[test]
fn the_episodes_of_a_show_fold_into_the_show() {
    let events = vec![
        event("ana", "sh1", "e1", 10, Viewing::Progress { finished: true, ratio: 1.0 }),
        event("ana", "sh1", "e2", 20, Viewing::Progress { finished: false, ratio: 0.4 }),
        event("ana", "sh1", "e2", 30, Viewing::Play),
        event("ana", "sh1", "sh1", 40, Viewing::Saved),
    ];

    let show = &history_before(&events, "ana", 100)["sh1"];

    assert_eq!((show.started, show.finished, show.plays, show.listed), (2, 1, 1, true));
    assert!((show.furthest - 0.4).abs() < f32::EPSILON);
    assert_eq!(show.last_at, 40);
}

#[test]
fn the_last_reaction_before_the_cutoff_is_the_one_a_past_holds() {
    let events = vec![
        event("ana", "dune", "dune", 10, Viewing::Reacted(Reaction::NotForMe)),
        event("ana", "dune", "dune", 20, Viewing::Reacted(Reaction::Love)),
        event("ana", "dune", "dune", 30, Viewing::Reacted(Reaction::Like)),
    ];

    let past = history_before(&events, "ana", 30);

    assert_eq!(past["dune"].reaction, Some(Reaction::Love));
}

#[test]
fn a_target_is_a_title_finished_and_first_touched_inside_the_window() {
    let events = vec![
        event("ana", "dune", "dune", 50, Viewing::Saved),
        event("ana", "dune", "dune", 120, Viewing::Play),
        finished("ana", "dune", 180),
        event("ana", "old", "old", 80, Viewing::Play),
        finished("ana", "old", 150),
        event("ana", "dropped", "dropped", 130, Viewing::Play),
        finished("bob", "heat", 110),
    ];

    let found = targets(&events, 100);

    let found: Vec<(&str, &str, i64)> = found.iter().map(|t| (t.user_id.as_str(), t.title.as_str(), t.at)).collect();
    assert_eq!(found, [("bob", "heat", 110), ("ana", "dune", 120)]);
}

#[test]
fn the_household_counts_only_the_plays_before_the_cutoff() {
    let events = vec![
        event("ana", "dune", "dune", 10, Viewing::Play),
        event("ana", "dune", "dune", 20, Viewing::Play),
        finished("bob", "heat", 30),
        event("bob", "arrival", "arrival", 100, Viewing::Play),
    ];

    let mut played = household_before(&events, 100);
    played.sort();

    assert_eq!(played, [("ana".to_string(), "dune".to_string())]);
}
