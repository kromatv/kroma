//! The published MiniLM ranking texts by what they mean, which a small model of
//! random weights cannot show. With the three files of the model in a folder:
//!
//! KROMA_EMBED_MODEL_DIR=models/minilm \
//!   cargo test -p kroma-vector --features semantic --test live_minilm -- --ignored
#![cfg(feature = "semantic")]

use kroma_vector::default_embedder;

#[test]
#[ignore = "needs the MiniLM model files on disk"]
fn minilm_ranks_by_meaning_and_not_by_words() {
    let minilm = default_embedder();

    let christmas = minilm.embed("a heartwarming christmas movie about santa and family");
    let holiday = minilm.embed("a festive holiday film with father christmas giving gifts");
    let war = minilm.embed("a brutal documentary about tank warfare and combat");

    let near_christmas = |other: &[f32]| -> f32 {
        christmas.iter().zip(other).map(|(x, y)| x * y).sum()
    };
    let (near, far) = (near_christmas(&holiday), near_christmas(&war));
    assert_eq!(minilm.dim(), 384);
    assert!(near > far + 0.1, "holiday {near:.3}, war {far:.3}");
}
