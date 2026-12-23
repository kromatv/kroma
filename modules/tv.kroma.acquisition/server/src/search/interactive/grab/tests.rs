use super::*;
use kroma_scene::Reason;

#[test]
fn an_upgrade_or_a_copy_beside_lands_on_what_is_on_disk() {
    assert!(replaces(Some(Verdict::Upgrade(Reason::Quality))));
    assert!(replaces(Some(Verdict::Beside(Reason::Formats))));
}

#[test]
fn grabbing_a_release_the_rules_called_no_better_still_lands_on_what_is_on_disk() {
    assert!(replaces(Some(Verdict::NotBetter(Reason::LowerQuality))));
}

#[test]
fn a_fill_or_an_unjudged_release_lands_in_an_empty_slot() {
    assert!(!replaces(Some(Verdict::Fill)));
    assert!(!replaces(None));
}
