use crate::domain::metadata::MovieCollection;

use super::*;

fn rated_before_collections_were_named() -> Metadata {
    let mut rated = legacy(438631, "12");
    rated.ratings.insert("FR".into(), "12".into());
    rated.tmdb_genre_ids = vec![878];
    rated.studios = vec!["Legendary Pictures".into()];
    rated.original_language = Some("en".into());
    rated.taste.collection = Some(726871);
    rated.taste.votes = Some(12_418);
    rated
}

fn named() -> Metadata {
    Metadata {
        collection: Some(MovieCollection {
            id: 726871,
            name: "Dune Collection".into(),
        }),
        ..rated_before_collections_were_named()
    }
}

fn answer(collection: Value) -> Value {
    json!({ "id": 438631, "belongs_to_collection": collection })
}

fn dune() -> Value {
    json!({ "id": 726871, "name": "Dune Collection" })
}

fn everything() -> Value {
    json!({
        "id": 438631,
        "vote_count": 12418,
        "genres": [{ "id": 878, "name": "Science-fiction" }],
        "production_companies": [{ "name": "Legendary Pictures" }],
        "belongs_to_collection": { "id": 726871, "name": "Dune : la saga" },
        "release_dates": { "results": [
            { "iso_3166_1": "FR", "release_dates": [{ "certification": "12" }] },
        ]},
    })
}

fn stored(state: &SharedState) -> Metadata {
    db::get_item(&state.db, "dune")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap()
}

fn written_when(lacking: fn(&mut Metadata)) -> bool {
    let asked = Asked {
        api_key: "test-key",
        server: "FR".into(),
        language: "fr-FR".into(),
    };
    let mut meta = named();
    lacking(&mut meta);
    let mut written = false;
    asked
        .rate(Target::Movie, Some(meta), |_| {
            written = true;
            Ok(())
        })
        .unwrap();
    written
}

#[test]
fn a_film_rated_before_collections_were_named_is_queued_for_the_name_alone() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    db::set_item_metadata(&state.db, "dune", &rated_before_collections_were_named()).unwrap();
    let _tmdb = FakeTmdb::start(|_| (200, answer(dune())));

    let queued = enumerate(&state).unwrap();
    process(&context(&state), "dune").unwrap();

    assert_eq!(
        queued,
        vec![("dune".into(), "tmdb:438631:collection".into())]
    );
    assert_eq!(stored(&state).collection, named().collection);
    assert!(enumerate(&state).unwrap().is_empty());
}

#[test]
fn a_collection_name_missing_from_tmdb_is_retried() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    let mut rated = rated_before_collections_were_named();
    rated.studios.clear();
    db::set_item_metadata(&state.db, "dune", &rated).unwrap();

    let unnamed = {
        let _tmdb = FakeTmdb::start(|_| {
            let mut unnamed = answer(json!({ "id": 726871 }));
            unnamed["production_companies"] = json!([{ "name": "Legendary Pictures" }]);
            (200, unnamed)
        });
        process(&context(&state), "dune")
    };
    let first = stored(&state);
    let _tmdb = FakeTmdb::start(|_| (200, answer(dune())));
    process(&context(&state), "dune").unwrap();

    assert!(unnamed.is_err());
    assert!(first.collection.is_none());
    assert_eq!(first.studios, ["Legendary Pictures"]);
    assert_eq!(stored(&state).collection, named().collection);
    assert_eq!(stored(&state).taste, rated.taste);
    assert!(enumerate(&state).unwrap().is_empty());
}

#[test]
fn a_film_tmdb_took_out_of_its_collection_is_settled_without_one() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    db::set_item_metadata(&state.db, "dune", &rated_before_collections_were_named()).unwrap();
    let _tmdb = FakeTmdb::start(|_| (200, answer(Value::Null)));

    process(&context(&state), "dune").unwrap();

    assert!(stored(&state).collection.is_none());
}

#[test]
fn a_title_is_written_again_only_for_a_fact_it_lacked() {
    let _tmdb = FakeTmdb::start(|_| (200, everything()));

    let written = [
        written_when(|_| {}),
        written_when(|meta| meta.ratings.clear()),
        written_when(|meta| meta.tmdb_genre_ids.clear()),
        written_when(|meta| meta.taste = TasteFacts::default()),
        written_when(|meta| meta.studios.clear()),
        written_when(|meta| meta.collection = None),
    ];

    assert_eq!(written, [false, true, true, true, true, true]);
}
