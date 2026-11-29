use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::{film, series};
use crate::services::reco::genre::COMEDY;

fn listed(id: &str, tmdb: u64, also_liked: &[u64]) -> TitleFacts {
    TitleFacts { tmdb_id: Some(tmdb), also_liked: also_liked.to_vec(), ..film(id, &[COMEDY], &[], "") }
}

fn liked(ids: &[(&str, f32)]) -> Vec<(String, f32)> {
    ids.iter().map(|(id, weight)| (id.to_string(), *weight)).collect()
}

#[test]
fn a_title_listed_beside_more_of_what_the_viewer_liked_scores_higher() {
    let catalog = Catalog::build(vec![
        listed("arrival", 1, &[10, 11, 99]),
        listed("sicario", 2, &[11]),
        listed("contact", 10, &[]),
        listed("enemy", 11, &[]),
    ]);

    let scores = recommended(&catalog, &liked(&[("arrival", 1.0), ("sicario", 0.5)]));

    assert_eq!(scores.len(), 2, "{scores:?}");
    assert_eq!(scores.get("enemy").copied(), Some(1.0));
    let contact = scores["contact"];
    assert!((contact - 1.0 / 1.45).abs() < 1e-6, "{contact}");
}

#[test]
fn a_film_s_list_never_reaches_a_show_with_the_same_id() {
    let catalog = Catalog::build(vec![
        listed("arrival", 1, &[10]),
        TitleFacts { tmdb_id: Some(10), ..series("the-office", &[COMEDY]) },
    ]);

    let scores = recommended(&catalog, &liked(&[("arrival", 1.0)]));

    assert!(scores.is_empty(), "{scores:?}");
}

#[test]
fn nothing_liked_recommends_nothing() {
    let catalog = Catalog::build(vec![listed("arrival", 1, &[10]), listed("contact", 10, &[])]);

    assert!(recommended(&catalog, &[]).is_empty());
}
