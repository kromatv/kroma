use super::*;
use crate::services::pairing::grants::test_support::{file, granted, grants, seq_mint, Scoped};
use crate::services::pairing::grants::PollState;

#[test]
fn mint_keeps_going_until_it_finds_a_free_handle() {
    let g = grants();
    let (first, _) = file(&g, "tv", || "fixed".to_string());
    let mut proposals = ["fixed".to_string(), "other".to_string()].into_iter();
    let (second, _) = file(&g, "tv", move || proposals.next().expect("mint ran dry"));
    assert_eq!(first, "fixed");
    assert_eq!(second, "other");
}

#[test]
fn refiling_drops_the_callers_own_entries_and_leaves_the_rest() {
    let g: Grants<Scoped> = Grants::new(300, 4, 4);
    let mut mint = seq_mint();
    let (doomed, _) = file(&g, ("home", "old"), &mut mint);
    let (_, kept) = file(&g, ("home", "new"), &mut mint);
    assert!(g.authorize(&doomed, granted()));

    let again = g.insert(("home", "old"), &mut mint);
    assert!(again.filed.is_some());
    assert_eq!(
        again.orphans.len(),
        1,
        "the replaced entry surrendered its tokens"
    );
    assert_eq!(g.len(), 2);
    assert!(matches!(g.poll(&kept), PollState::Pending));
}

#[test]
fn a_full_scope_is_refused_even_while_the_store_has_room() {
    let g: Grants<&str> = Grants::new(300, 4, 2);
    let mut mint = seq_mint();
    file(&g, "mine", &mut mint);
    file(&g, "mine", &mut mint);
    file(&g, "theirs", &mut mint);

    let refused = g.insert("mine", &mut mint);
    assert!(refused.filed.is_none());
    assert_eq!(g.len(), 3, "nobody was pushed out to make room");
    assert!(g.insert("theirs", &mut mint).filed.is_some());
}

#[test]
fn a_full_store_takes_room_from_the_scope_holding_the_most() {
    let g: Grants<Scoped> = Grants::new(300, 4, 3);
    let mut mint = seq_mint();
    let (_, flood) = file(&g, ("loud", "1"), &mut mint);
    file(&g, ("loud", "2"), &mut mint);
    file(&g, ("loud", "3"), &mut mint);
    let (_, quiet) = file(&g, ("quiet", "1"), &mut mint);

    let arrival = g.insert(("new", "1"), &mut mint);
    assert!(arrival.filed.is_some());
    assert_eq!(g.len(), 4);
    assert!(
        matches!(g.poll(&flood), PollState::Unknown),
        "the oldest of the most"
    );
    assert!(
        matches!(g.poll(&quiet), PollState::Pending),
        "one scope, one beacon"
    );
}

#[test]
fn an_entry_crowded_out_surrenders_its_tokens_like_a_lapse_does() {
    let g: Grants<Scoped> = Grants::new(300, 2, 2);
    let mut mint = seq_mint();
    let (doomed, _) = file(&g, ("loud", "1"), &mut mint);
    file(&g, ("loud", "2"), &mut mint);
    assert!(g.authorize(&doomed, granted()));
    assert!(g.take_orphans().is_empty(), "nothing has left yet");

    assert!(g.insert(("new", "1"), &mut mint).filed.is_some());
    let orphans = g.take_orphans();
    assert_eq!(orphans.len(), 1);
    assert_eq!(orphans[0].token, "tok");
}

#[test]
fn a_caller_is_refused_rather_than_making_room_among_its_own() {
    let g: Grants<Scoped> = Grants::new(300, 2, 8);
    let mut mint = seq_mint();
    let (_, first) = file(&g, ("mine", "1"), &mut mint);
    file(&g, ("mine", "2"), &mut mint);

    let refused = g.insert(("mine", "3"), &mut mint);
    assert!(refused.filed.is_none());
    assert!(matches!(g.poll(&first), PollState::Pending));
}
