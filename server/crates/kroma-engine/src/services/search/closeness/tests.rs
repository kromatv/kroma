use super::*;

fn words(raw: &str) -> Vec<String> {
    raw.split(' ').map(str::to_string).collect()
}

fn closeness(name: &str, typed: &str) -> Option<u32> {
    Sought::of(&words(typed)).closeness(&Name::of(words(name)))
}

#[test]
fn a_whole_word_counts_more_than_its_beginning_and_a_beginning_more_than_a_typo() {
    assert_eq!(closeness("tom hardy", "hardy"), Some(EXACT));
    assert_eq!(closeness("tom hardy", "har"), Some(PREFIX));
    assert_eq!(closeness("tom hardy", "hardi"), Some(TYPO));
    assert_eq!(closeness("tom hardy", "tom hardy"), Some(2 * EXACT));
}

#[test]
fn only_the_last_word_may_be_unfinished() {
    assert_eq!(closeness("tom hardy", "tom h"), Some(EXACT + PREFIX));
    assert_eq!(closeness("tom hardy", "har tom"), None);
}

#[test]
fn a_word_of_the_name_answers_one_word_sought() {
    assert_eq!(closeness("tom hardy", "tom tom"), None);
    assert_eq!(closeness("tom tom", "tom tom"), Some(2 * EXACT));
}

#[test]
fn a_typo_that_brings_letters_the_name_has_not_is_forgiven_as_far_as_the_budget() {
    assert_eq!(closeness("villeneuve", "villenexze"), Some(TYPO));
    assert_eq!(closeness("villeneuve", "villenxqze"), None);
    assert_eq!(closeness("hardy", "bardi"), None);
    assert_eq!(closeness("hard", "hart"), None);
}

#[test]
fn a_name_with_the_letters_of_a_word_in_another_order_is_not_that_word() {
    assert_eq!(closeness("dater", "trade"), None);
    assert_eq!(closeness("da ter", "trade"), None);
}

#[test]
fn edits_are_counted_up_to_the_budget() {
    assert!(within("villeneuve", "villenueve", 2));
    assert!(!within("villeneuve", "villenueve", 1));
    assert!(within("hardy", "hardi", 1));
    assert!(!within("hardy", "hard", 0));
    assert!(!within("a", "abcd", 2));
    assert!(within("abcd", "ab", 2));
    assert!(within("denis", "dennis", 1));
    assert!(within("zoé", "zoe", 1));
}

#[test]
fn a_longer_word_forgives_more() {
    let budgets = ["tom", "hard", "hardy", "chalamet", "villeneuve"]
        .map(|word| typos_in(word, SPELLED_EXACTLY));

    assert_eq!(budgets, [0, 0, 1, 1, 2]);
}
