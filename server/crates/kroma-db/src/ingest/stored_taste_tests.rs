use kroma_domain::{Metadata, MovieCollection, TasteFacts};

use super::set_item_metadata;
use super::test_support::{meta, pool};

fn tasted() -> Metadata {
    Metadata {
        collection: Some(MovieCollection {
            id: 726_871,
            name: "Dune Collection".into(),
        }),
        taste: TasteFacts {
            keywords: vec!["desert".into(), "prophecy".into()],
            collection: Some(726_871),
            votes: Some(12_418),
            also_liked: vec![693_134, 335_984],
        },
        ..meta(438_631, "Dune")
    }
}

fn seed(p: &crate::Pool) {
    p.get()
        .unwrap()
        .execute_batch(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
             INSERT INTO items (id,kind,title,container,library,added_at)
               VALUES ('m1','movie','Dune','mkv','lib','t');",
        )
        .unwrap();
}

#[test]
fn a_films_taste_facts_are_stored_and_never_sent_to_a_client() {
    let p = pool();
    seed(&p);

    set_item_metadata(&p, "m1", &tasted()).unwrap();

    let stored = crate::get_item(&p, "m1").unwrap().unwrap().metadata.unwrap();
    assert_eq!(stored.taste, tasted().taste);
    let json = serde_json::to_value(&stored).unwrap();
    assert!(json.get("taste").is_none());
    assert_eq!(
        json["collection"],
        serde_json::json!({ "id": 726871, "name": "Dune Collection" })
    );
}

#[test]
fn a_title_tmdb_was_never_asked_about_stores_no_taste_facts() {
    let p = pool();
    seed(&p);

    set_item_metadata(&p, "m1", &meta(438_631, "Dune")).unwrap();

    let blob: String = p
        .get()
        .unwrap()
        .query_row("SELECT metadata FROM items WHERE id = 'm1'", [], |r| r.get(0))
        .unwrap();
    assert!(!blob.contains("\"taste\""), "{blob}");
}
