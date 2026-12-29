use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::{json, Value};

use super::*;
use crate::point::{Point, StubFn};
use crate::test_support::test_state_with_embedder;

fn counting(calls: &Arc<AtomicUsize>, answer: Value) -> StubFn {
    let calls = Arc::clone(calls);
    Arc::new(move |_, _| {
        calls.fetch_add(1, Ordering::SeqCst);
        Some(answer.clone())
    })
}

fn embedding(module: &str, calls: &Arc<AtomicUsize>, answer: Value) -> SharedState {
    test_state_with_embedder(Point::stubs(
        "embedder",
        vec![(module, counting(calls, answer))],
    ))
}

fn vector_module(calls: &Arc<AtomicUsize>) -> SharedState {
    embedding("tv.kroma.vector", calls, json!([0.6, 0.8]))
}

#[test]
fn a_phrase_asked_again_is_not_embedded_again() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = vector_module(&calls);
    let phrases = Phrases::default();

    let first = phrases.vector(&state, 2, "cozy autumn drama");
    let again = phrases.vector(&state, 2, "cozy autumn drama");

    assert_eq!(&*first, &[0.6, 0.8]);
    assert_eq!(&*again, &[0.6, 0.8]);
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[test]
fn a_phrase_embedded_before_a_restart_is_not_embedded_again() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = vector_module(&calls);
    Phrases::default().vector(&state, 2, "heist thriller");

    let after_restart = Phrases::default().vector(&state, 2, "heist thriller");

    assert_eq!(&*after_restart, &[0.6, 0.8]);
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[test]
fn a_phrase_is_embedded_again_once_the_embedder_answers_at_another_width() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = vector_module(&calls);
    let phrases = Phrases::default();
    phrases.vector(&state, 2, "neon night drive");

    phrases.vector(&state, 3, "neon night drive");

    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn another_module_answering_embeds_the_phrase_itself() {
    let calls = Arc::new(AtomicUsize::new(0));
    let phrases = Phrases::default();
    phrases.vector(&vector_module(&calls), 2, "action movie");

    let other = embedding("org.example.vectors", &calls, json!([0.8, 0.6]));
    let theirs = phrases.vector(&other, 2, "action movie");

    assert_eq!(&*theirs, &[0.8, 0.6]);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn an_embedder_that_answers_nothing_is_asked_again_next_time() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = embedding("tv.kroma.vector", &calls, json!([]));
    let phrases = Phrases::default();

    let first = phrases.vector(&state, 2, "tearjerker");
    phrases.vector(&state, 2, "tearjerker");

    assert!(first.is_empty());
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn a_phrase_vector_that_cannot_be_kept_is_still_used() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = vector_module(&calls);
    state.db.execute("DROP TABLE phrase_vectors", []).unwrap();
    let phrases = Phrases::default();

    let first = phrases.vector(&state, 2, "slow burn mystery");
    let again = phrases.vector(&state, 2, "slow burn mystery");

    assert_eq!(&*first, &[0.6, 0.8]);
    assert_eq!(&*again, &[0.6, 0.8]);
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[test]
fn an_embedder_that_gives_no_width_is_not_asked() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = vector_module(&calls);

    let vector = Phrases::default().vector(&state, 0, "road trip");

    assert!(vector.is_empty());
    assert_eq!(calls.load(Ordering::SeqCst), 0);
}

#[test]
fn no_embedder_installed_reads_as_no_vector() {
    let state = test_state_with_embedder(Point::absent("embedder"));

    let vector = Phrases::default().vector(&state, 2, "neon night drive");

    assert!(vector.is_empty());
}

fn meta_module(module: &str, calls: &Arc<AtomicUsize>, dim: usize) -> SharedState {
    embedding(module, calls, json!({ "dim": dim, "relevance_floor": 0.2 }))
}

#[test]
fn the_embedder_is_asked_its_width_once_an_hour() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = meta_module("tv.kroma.vector", &calls, 384);
    let phrases = Phrases::default();

    let noon = 12 * META_FRESH_FOR_MS;
    let first = phrases.meta_at(&state, noon);
    let within = phrases.meta_at(&state, noon + META_FRESH_FOR_MS - 1);
    let after = phrases.meta_at(&state, noon + META_FRESH_FOR_MS);

    assert_eq!((first.dim, within.dim, after.dim), (384, 384, 384));
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn a_width_of_one_is_a_width() {
    let calls = Arc::new(AtomicUsize::new(0));
    let phrases = Phrases::default();
    let state = meta_module("tv.kroma.vector", &calls, 1);
    phrases.meta_at(&state, 0);
    phrases.meta_at(&state, 0);
    let asked_its_width = calls.swap(0, Ordering::SeqCst);

    let vector = phrases.vector(
        &embedding("tv.kroma.vector", &calls, json!([1.0])),
        1,
        "noir",
    );

    assert_eq!(asked_its_width, 1);
    assert_eq!(&*vector, &[1.0]);
}

#[test]
fn a_hundred_and_twenty_eight_phrases_are_held_and_one_more_starts_again() {
    let phrases = Phrases::default();
    let keep = |n: usize| {
        let entry = Held {
            module: "tv.kroma.vector".into(),
            vector: Arc::from([n as f32]),
        };
        phrases.keep(&n.to_string(), entry);
    };
    let holds = |n: usize| {
        phrases
            .recall("tv.kroma.vector", 1, &n.to_string())
            .is_some()
    };

    (0..MOST_HELD).for_each(keep);
    let all = (0..MOST_HELD).all(holds);
    keep(MOST_HELD);

    assert!(all);
    assert_eq!((holds(0), holds(MOST_HELD)), (false, true));
}

#[test]
fn another_module_answering_is_asked_its_own_width() {
    let calls = Arc::new(AtomicUsize::new(0));
    let phrases = Phrases::default();
    phrases.meta_at(&meta_module("tv.kroma.vector", &calls, 384), 0);

    let theirs = phrases.meta_at(&meta_module("org.example.vectors", &calls, 512), 1);

    assert_eq!(theirs.dim, 512);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn an_answer_of_no_width_is_asked_again() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = meta_module("tv.kroma.vector", &calls, 0);
    let phrases = Phrases::default();

    phrases.meta(&state);
    let again = phrases.meta(&state);

    assert_eq!(again.dim, 0);
    assert_eq!(calls.load(Ordering::SeqCst), 2);
}

#[test]
fn no_embedder_installed_reads_as_no_width() {
    let state = test_state_with_embedder(Point::absent("embedder"));

    let meta = Phrases::default().meta(&state);

    assert_eq!(meta, Meta::default());
}

#[test]
fn what_the_embedder_said_before_the_last_start_is_not_waited_for_again() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = meta_module("tv.kroma.vector", &calls, 384);
    let told = Phrases::default().meta(&state);

    let after_a_start = Phrases::default().meta(&state);

    assert_eq!(after_a_start, told);
    assert_eq!(calls.load(Ordering::SeqCst), 1);
}

#[test]
fn what_another_embedder_said_before_the_last_start_does_not_count() {
    let calls = Arc::new(AtomicUsize::new(0));
    let state = meta_module("tv.kroma.vector", &calls, 384);
    let said = json!({ "module": "org.example.vectors", "dim": 512, "relevance_floor": 0.2 });
    state
        .settings
        .set_internal(&state.db, SAID_KEY, said)
        .unwrap();

    let meta = Phrases::default().meta(&state);

    assert_eq!(meta.dim, 384);
}

fn embedder_of(dim: &Arc<AtomicUsize>) -> SharedState {
    let dim = Arc::clone(dim);
    test_state_with_embedder(Point::stub("embedder", move |_, _| {
        Some(json!({ "dim": dim.load(Ordering::SeqCst), "relevance_floor": 0.2 }))
    }))
}

#[test]
fn an_embedder_that_comes_up_with_another_width_is_told_apart_from_the_same() {
    let dim = Arc::new(AtomicUsize::new(384));
    let state = embedder_of(&dim);
    Phrases::default().meta(&state);
    let phrases = Phrases::default();

    let same = phrases.ask_again(&state);
    dim.store(512, Ordering::SeqCst);
    let other = phrases.ask_again(&state);

    assert_eq!((same, other), (false, true));
    assert_eq!(phrases.meta(&state).dim, 512);
    assert_eq!(Phrases::default().meta(&state).dim, 512);
}

#[test]
fn an_embedder_that_does_not_answer_once_up_leaves_what_it_said_before() {
    let dim = Arc::new(AtomicUsize::new(384));
    let state = embedder_of(&dim);
    let phrases = Phrases::default();
    phrases.meta(&state);
    dim.store(0, Ordering::SeqCst);

    let other = phrases.ask_again(&state);

    assert!(!other);
    assert_eq!(phrases.meta(&state).dim, 384);
}
