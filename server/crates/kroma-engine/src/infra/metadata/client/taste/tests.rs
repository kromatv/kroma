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

#[test]
fn a_collection_tmdb_does_not_name_is_left_out() {
    let unnamed = [
        r#"{"id": 1, "belongs_to_collection": {"id": 726871}}"#,
        r#"{"id": 1, "belongs_to_collection": {"id": 726871, "name": null}}"#,
        r#"{"id": 1, "belongs_to_collection": {"id": 726871, "name": " "}}"#,
        r#"{"id": 1, "belongs_to_collection": {"id": 0, "name": "Dune Collection"}}"#,
        r#"{"id": 1, "belongs_to_collection": null}"#,
    ];

    let kept: Vec<_> = unnamed
        .iter()
        .map(|raw| take_collection(&mut details(raw)))
        .collect();

    assert_eq!(kept, [None, None, None, None, None]);
}

#[test]
fn a_collection_name_is_kept_without_the_spaces_around_it() {
    let mut film =
        details(r#"{"id": 1, "belongs_to_collection": {"id": 1, "name": " Dune Collection "}}"#);

    let collection = take_collection(&mut film);

    assert_eq!(
        collection,
        Some(MovieCollection {
            id: 1,
            name: "Dune Collection".into(),
        })
    );
    assert!(film.belongs_to_collection.is_none());
}
