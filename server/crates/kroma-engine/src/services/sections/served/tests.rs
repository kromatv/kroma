use serde_json::Value;

use super::*;
use crate::model::{Layout, SectionItem};
use crate::services::sent_json::Encoding;

fn page() -> Served {
    let show = SectionItem::Show { show: Box::default() };
    let rail = |id: &str| Section::rail(id, id.into(), None, vec![show.clone(); 3]);
    let ranked = Section { layout: Layout::Ranked, ..rail("top") };
    Served::from(vec![rail("recent"), ranked])
}

fn layouts(sent: &SentJson) -> Vec<Value> {
    let page: Value = serde_json::from_slice(&sent.in_encoding(Encoding::Identity)).unwrap();
    let sections = page.as_array().unwrap().iter();
    sections.map(|section| section["layout"].clone()).collect()
}

#[test]
fn the_cards_of_a_page_are_written_once_for_the_visits_that_follow() {
    let page = page();

    let first = page.cards(Some(Accepts::parse(None))).unwrap();
    let second = page.cards(Some(Accepts::parse(None))).unwrap();

    assert!(Arc::ptr_eq(&first, &second));
}

#[test]
fn a_client_that_draws_more_is_sent_its_own_form_of_the_page() {
    let page = page();

    let older = page.cards(Some(Accepts::parse(None))).unwrap();
    let newer = page.cards(Some(Accepts::parse(Some("ranked")))).unwrap();
    let whole = page.cards(None).unwrap();

    assert_eq!(layouts(&older), ["rail", "rail"]);
    assert_eq!(layouts(&newer), ["rail", "ranked"]);
    assert_eq!(layouts(&whole), ["rail", "ranked"]);
}

#[test]
fn the_form_asked_for_first_is_let_go_past_the_fourth() {
    let page = page();
    let asked = ["ranked", "wide", "hero", "mosaic"];
    let first = page.cards(None).unwrap();

    let others = asked.map(|layout| page.cards(Some(Accepts::parse(Some(layout)))).unwrap());

    assert!(!Arc::ptr_eq(&first, &page.cards(None).unwrap()));
    let last = page.cards(Some(Accepts::parse(Some("mosaic")))).unwrap();
    assert!(Arc::ptr_eq(&others[3], &last));
}
