use super::*;
use std::collections::HashMap;

use crate::db::{Engagement, TitleFacts};
use crate::model::Reaction;
use crate::services::reco::Catalog;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::catalog::Traits;
use crate::services::reco::genre::{COMEDY, HORROR};

const NOW: i64 = 1_800_000_000;

struct Shelf(Catalog);

impl Shelf {
    fn with<const N: usize>(titles: [TitleFacts; N]) -> Self {
        let others = ["x", "y", "z"].map(|id| film(id, &[COMEDY], &["Somebody Else"], "Another"));
        Self(Catalog::build(titles.into_iter().chain(others).collect()))
    }

    fn why(&self) -> Option<Appeal<'_>> {
        let finished = Engagement {
            started: 1,
            finished: 1,
            plays: 1,
            last_at: NOW,
            ..Engagement::default()
        };
        let refused = Engagement {
            reaction: Some(Reaction::NotForMe),
            last_at: NOW,
            ..Engagement::default()
        };
        let mut history = HashMap::from([("liked".to_string(), finished)]);
        history.extend(["refused", "refused too"].map(|id| (id.to_string(), refused.clone())));
        let taste = Taste::read(&self.0, &history, NOW);
        taste.appeal(self.0.get("offered").unwrap())
    }
}

#[test]
fn a_title_speaks_by_the_one_thing_it_shares_with_what_was_liked() {
    let of_genre = |id| film(id, &[HORROR], &[], "");
    let played = |id| film(id, &[], &["Al Pacino"], "");
    let directed = |id| film(id, &[], &[], "Michael Mann");
    let named = |id| TitleFacts {
        genre_names: vec!["Noir".into()],
        ..film(id, &[], &[], "")
    };

    assert_eq!(
        Shelf::with([of_genre("liked"), of_genre("offered")]).why(),
        Some(Appeal::Genre("horror"))
    );
    assert_eq!(
        Shelf::with([played("liked"), played("offered")]).why(),
        Some(Appeal::With("Al Pacino"))
    );
    assert_eq!(
        Shelf::with([directed("liked"), directed("offered")]).why(),
        Some(Appeal::From("Michael Mann"))
    );
    assert_eq!(
        Shelf::with([named("liked"), named("offered")]).why(),
        Some(Appeal::NamedGenre("Noir"))
    );
}

#[test]
fn a_theme_nobody_would_say_aloud_is_no_reason() {
    let themed = |id| TitleFacts {
        keywords: vec!["heist".into()],
        ..film(id, &[], &[], "")
    };

    let titles = ["liked", "offered"].map(themed);
    let shelf = Shelf(Catalog::build_with(titles.into(), &Traits::BESIDE));

    assert_eq!(shelf.why(), None);
}

#[test]
fn a_title_closer_to_what_was_turned_down_has_no_reason() {
    let cast = ["Jane Roe", "John Doe"];
    let liked = film("liked", &[HORROR], &[], "");
    let offered = film("offered", &[HORROR], &cast, "Alan Smithee");
    let refused = |id| film(id, &[COMEDY], &cast, "Alan Smithee");

    assert_eq!(
        Shelf::with([liked.clone(), offered.clone()]).why(),
        Some(Appeal::Genre("horror"))
    );
    assert_eq!(
        Shelf::with([liked, offered, refused("refused"), refused("refused too")]).why(),
        None
    );
}
