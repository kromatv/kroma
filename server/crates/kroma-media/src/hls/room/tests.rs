use std::time::Duration;

use super::super::naming::session_dir;
use super::super::reclaim::BUDGET_GRACE;
use super::super::session::testing::{
    fill, keys, registry, registry_with_budget, seed_here, LIVE,
};
use super::*;

const QUIET: Duration = Duration::from_secs(BUDGET_GRACE.as_secs() + 5);

#[tokio::test]
async fn the_cap_takes_the_oldest_session_that_has_gone_quiet() {
    let (s, _dir) = registry(
        "quiet",
        2,
        &[("itA:copy:0:a0", QUIET), ("itB:aac:0:a0", LIVE)],
    )
    .await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map, Places::Ffmpeg).await
    };

    assert!(room);
    assert_eq!(keys(&s).await, ["itB:aac:0:a0"]);
    assert!(!s.root.join(session_dir("itA:copy:0:a0")).exists());
}

#[tokio::test]
async fn the_cap_never_takes_a_session_someone_is_reading() {
    let (s, _dir) = registry(
        "cap-live",
        2,
        &[
            ("itA:copy:0:a0", Duration::from_secs(3)),
            ("itB:aac:0:a0", LIVE),
        ],
    )
    .await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map, Places::Ffmpeg).await
    };

    assert!(!room);
    assert_eq!(keys(&s).await, ["itA:copy:0:a0", "itB:aac:0:a0"]);
}

#[tokio::test]
async fn a_registry_under_its_cap_has_room() {
    let (s, _dir) = registry("cap-room", 3, &[("itA:copy:0:a0", LIVE)]).await;

    let room = {
        let mut map = s.inner.lock().await;
        s.make_room(&mut map, Places::Ffmpeg).await
    };

    assert!(room);
}

#[tokio::test]
async fn making_room_trims_the_cache_oldest_first_and_no_further_than_its_budget() {
    let older = QUIET + Duration::from_secs(5);
    let (s, _dir) = registry_with_budget(
        "trim-order",
        8,
        500,
        &[
            ("itA:copy:0:a0", QUIET),
            ("itB:copy:0:a0", older),
            ("itC:copy:0:a0", QUIET),
        ],
    )
    .await;
    for key in ["itA:copy:0:a0", "itB:copy:0:a0", "itC:copy:0:a0"] {
        fill(&s, key, 250);
    }

    let room = s.make_room(&mut *s.inner.lock().await, Places::Ffmpeg).await;

    assert!(room);
    assert_eq!(keys(&s).await, ["itA:copy:0:a0", "itC:copy:0:a0"]);
}

#[tokio::test]
async fn films_read_here_take_no_place_of_ffmpeg() {
    let (s, _dir) = registry("here-apart", 1, &[]).await;
    for title in ["itA", "itB", "itC"] {
        seed_here(&s, &format!("{title}:copy:0:a0"), LIVE).await;
    }

    let room = s.make_room(&mut *s.inner.lock().await, Places::Ffmpeg).await;

    assert!(room);
    assert_eq!(keys(&s).await.len(), 3);
}

#[tokio::test]
async fn a_film_read_here_finds_a_place_where_ffmpeg_has_none_left() {
    let (s, _dir) = registry("here-room", 1, &[("itA:copy:0:a0", LIVE)]).await;

    let mut map = s.inner.lock().await;

    assert!(s.make_room(&mut map, Places::Here).await);
    assert!(!s.make_room(&mut map, Places::Ffmpeg).await);
}

#[tokio::test]
async fn only_so_many_films_are_read_here_and_the_quietest_goes_first() {
    let (s, _dir) = registry("here-full", 1, &[]).await;
    seed_here(&s, "left:copy:0:a0", QUIET).await;
    for title in 1..FILMS_READ_HERE {
        seed_here(&s, &format!("it{title}:copy:0:a0"), LIVE).await;
    }
    let mut map = s.inner.lock().await;

    let room = s.make_room(&mut map, Places::Here).await;

    assert!(room);
    assert_eq!(map.len(), FILMS_READ_HERE - 1);
    assert!(!map.contains_key("left:copy:0:a0"));
}

#[tokio::test]
async fn the_budget_takes_no_film_read_here_for_it_would_free_nothing() {
    let (s, _dir) = registry_with_budget(
        "here-budget",
        8,
        100,
        &[("itA:copy:0:a0", QUIET), ("itB:copy:0:a0", QUIET)],
    )
    .await;
    seed_here(&s, "itC:copy:0:a0", QUIET + QUIET).await;
    fill(&s, "itA:copy:0:a0", 250);

    let room = s.make_room(&mut *s.inner.lock().await, Places::Ffmpeg).await;

    assert!(room);
    assert!(keys(&s).await.contains(&"itC:copy:0:a0".to_string()));
}
