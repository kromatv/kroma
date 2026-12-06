use kroma::serde_json::json;
use tokenizers::TokenizerImpl;
use tokenizers::models::unigram::Unigram as Reference;

use super::*;

const VOCAB: [(&str, f64); 14] = [
    ("<unk>", 0.0),
    ("a", -1.0),
    ("b", -1.5),
    ("c", -1.0),
    ("ab", -2.5),
    ("bc", -2.5),
    ("abc", -4.0),
    ("é", -3.0),
    ("éa", -3.5),
    ("▁", -0.5),
    ("▁ab", -2.0),
    ("ça", -6.0),
    ("a", -0.25),
    ("日本", -5.0),
];

fn both(vocab: &[(&str, f64)]) -> (Unigram, Reference) {
    let pieces: Vec<(String, f64)> = vocab.iter().map(|&(p, s)| (p.to_owned(), s)).collect();
    let saved = json!({ "type": "Unigram", "unk_id": 0, "vocab": pieces });
    let ours = kroma::serde_json::from_value(saved).unwrap();
    (ours, Reference::from(pieces, Some(0), false).unwrap())
}

fn random_sentences(alphabet: &[&str], count: usize) -> Vec<String> {
    let mut seed = 0x9e37_79b9_7f4a_7c15_u64;
    let mut next = move |below: usize| {
        seed = seed
            .wrapping_mul(6_364_136_223_846_793_005)
            .wrapping_add(1_442_695_040_888_963_407);
        (seed >> 33) as usize % below
    };
    (0..count)
        .map(|_| {
            (0..next(12))
                .map(|_| alphabet[next(alphabet.len())])
                .collect()
        })
        .collect()
}

#[test]
fn cuts_every_sentence_into_the_pieces_the_reference_unigram_finds() {
    let (ours, reference) = both(&VOCAB);
    let alphabet = [
        "a", "b", "c", "é", "▁", "ç", "x", "日", "本", "ab", "<unk>", "€",
    ];

    let sentences = random_sentences(&alphabet, 5_000);

    for sentence in sentences {
        assert_eq!(
            ours.tokenize(&sentence).unwrap(),
            reference.tokenize(&sentence).unwrap(),
            "{sentence:?}"
        );
    }
}

#[test]
fn fuses_a_run_of_unknown_characters_into_one_unknown_token() {
    let (ours, _) = both(&VOCAB);

    let tokens = ours.tokenize("axyzb").unwrap();

    let cut: Vec<_> = tokens
        .iter()
        .map(|t| (t.id, t.value.as_str(), t.offsets))
        .collect();
    assert_eq!(
        cut,
        [(12, "a", (0, 1)), (0, "xyz", (1, 4)), (2, "b", (4, 5))]
    );
}

#[test]
fn answers_the_vocabulary_the_reference_unigram_answers() {
    let (ours, reference) = both(&VOCAB);

    let lookups = (
        ours.get_vocab(),
        ours.get_vocab_size(),
        ours.token_to_id("▁ab"),
    );

    assert_eq!(
        lookups,
        (
            reference.get_vocab(),
            reference.get_vocab_size(),
            reference.token_to_id("▁ab")
        )
    );
    assert_eq!(ours.id_to_token(10).as_deref(), Some("▁ab"));
    assert!(ours.tokenize("").unwrap().is_empty());
}

#[test]
fn refuses_a_model_it_cannot_cut_exactly() {
    let saved = |kind: &str, unk_id: Option<usize>, byte_fallback: bool| json!({ "type": kind, "unk_id": unk_id, "vocab": [["<unk>", 0.0]], "byte_fallback": byte_fallback });
    let models = [
        saved("Unigram", Some(0), false),
        saved("Unigram", Some(1), false),
        saved("Unigram", None, false),
        saved("Unigram", Some(0), true),
        saved("BPE", Some(0), false),
    ];

    let loaded = models.map(|model| kroma::serde_json::from_value::<Unigram>(model).is_ok());

    assert_eq!(loaded, [true, false, false, false, false]);
}

#[test]
fn neither_saves_nor_trains_the_tokenizer_it_reads() {
    let (mut ours, _) = both(&VOCAB);
    let trainer = ours.get_trainer();

    let refused = (
        ours.save(Path::new("."), None).is_err(),
        trainer.train(&mut ours).is_err(),
        Untrainable
            .feed(["a"].into_iter(), |s| Ok(vec![s.to_owned()]))
            .is_err(),
    );

    assert_eq!(refused, (true, true, true));
    assert!(!trainer.should_show_progress());
}

#[test]
#[ignore = "needs the MiniLM model files (models/minilm) on disk"]
fn encodes_the_model_tokenizer_as_the_stock_tokenizer_does() {
    let path = crate::model::place().dir.join("tokenizer.json");
    let ours = TokenizerImpl::<
        Unigram,
        tokenizers::NormalizerWrapper,
        tokenizers::PreTokenizerWrapper,
        tokenizers::PostProcessorWrapper,
        tokenizers::DecoderWrapper,
    >::from_file(&path)
    .unwrap();
    let stock = tokenizers::Tokenizer::from_file(&path).unwrap();
    let corpus = std::fs::read_to_string(std::env::var("TOKENIZER_CORPUS").unwrap()).unwrap();

    let differing: Vec<&str> = corpus
        .lines()
        .filter(|line| {
            let a = ours.encode(*line, true).unwrap();
            let b = stock.encode(*line, true).unwrap();
            (a.get_ids(), a.get_offsets()) != (b.get_ids(), b.get_offsets())
        })
        .collect();

    assert!(
        differing.is_empty(),
        "{} lines differ: {:?}",
        differing.len(),
        &differing[..differing.len().min(5)]
    );
}
