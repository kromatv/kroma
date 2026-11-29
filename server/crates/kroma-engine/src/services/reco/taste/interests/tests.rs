use super::*;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{ANIMATION, HORROR};

fn liked(ids: &[&str]) -> Vec<(String, f32)> {
    ids.iter().map(|id| (id.to_string(), 1.0)).collect()
}

fn library() -> Catalog {
    Catalog::build(vec![
        film("h1", &[HORROR], &[], ""),
        film("h2", &[HORROR], &[], ""),
        film("h3", &[HORROR], &[], ""),
        film("a1", &[ANIMATION], &[], ""),
        film("a2", &[ANIMATION], &[], ""),
        film("a3", &[ANIMATION], &[], ""),
        film("more-horror", &[HORROR], &[], ""),
        film("more-animation", &[ANIMATION], &[], ""),
    ])
}

#[test]
fn a_viewer_of_two_kinds_of_film_gets_one_interest_for_each() {
    let catalog = library();

    let interests = split(&catalog, &liked(&["h1", "h2", "h3", "a1", "a2", "a3"]));
    let home = |id: &str| nearest(&interests, catalog.get(id).unwrap()).0;

    assert_eq!(interests.len(), 2);
    assert_eq!(home("more-horror"), home("h1"));
    assert_eq!(home("more-animation"), home("a1"));
    assert_ne!(home("more-horror"), home("more-animation"));
}

#[test]
fn a_few_liked_titles_make_one_interest_and_none_make_none() {
    let catalog = library();

    assert_eq!(split(&catalog, &liked(&["h1", "a1"])).len(), 1);
    assert!(split(&catalog, &[]).is_empty());
    assert!(split(&catalog, &liked(&["not-in-the-library"])).is_empty());
}

#[test]
fn no_more_than_four_interests_however_wide_the_taste() {
    let titles: Vec<_> = (0..40).map(|n| film(&format!("t{n}"), &[n], &[], "")).collect();
    let catalog = Catalog::build(titles);
    let ids: Vec<String> = (0..40).map(|n| format!("t{n}")).collect();
    let liked: Vec<(String, f32)> = ids.iter().map(|id| (id.clone(), 1.0)).collect();

    assert_eq!(split(&catalog, &liked).len(), MOST);
}
