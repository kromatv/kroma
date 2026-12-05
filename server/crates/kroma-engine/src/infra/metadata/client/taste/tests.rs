use super::*;

fn details(raw: &str) -> Details {
    serde_json::from_str(raw).unwrap()
}

#[test]
fn a_film_keeps_its_saga_its_vote_count_and_what_tmdb_recommends_beside_it() {
    let mut film = details(
        r#"{"id": 438631, "vote_count": 12418,
            "belongs_to_collection": {"id": 726871, "name": "Dune Collection"},
            "keywords": {"keywords": [{"id": 1, "name": "desert"}]},
            "recommendations": {"page": 1, "results": [{"id": 693134}, {"id": 335984}]}}"#,
    );

    let taste = taste_of(&mut film);

    assert_eq!(taste.keywords, ["desert"]);
    assert_eq!((taste.collection, taste.votes), (Some(726871), Some(12418)));
    assert_eq!(taste.also_liked, [693134, 335984]);
    assert_eq!(
        take_collection(&mut film),
        Some(MovieCollection {
            id: 726871,
            name: "Dune Collection".into(),
        })
    );
}

#[test]
fn a_title_tmdb_knows_little_about_is_still_marked_as_asked() {
    let mut show = details(r#"{"id": 1, "name": "Local news"}"#);

    let taste = taste_of(&mut show);

    assert_eq!(taste.votes, Some(0));
    assert!(!taste.is_unasked());
    assert!(taste.also_liked.is_empty() && taste.collection.is_none());
}
