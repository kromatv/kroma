use std::cell::{Cell, RefCell};

use super::*;

mod scripted;

use scripted::{model_saying, silence};

const SENTENCE: [&str; 5] = ["<|0.00|>", "Bonjour", "Kroma", "<|0.04|>", "<|endoftext|>"];

fn heard(model: &Path, seconds: usize, lang: Option<&str>) -> Option<String> {
    transcribe(model, silence(model, seconds), lang, &|_, _| {}, &|| false)
}

#[test]
fn what_the_model_says_between_two_times_is_a_cue() {
    let model = model_saying(&SENTENCE);

    let vtt = heard(model.path(), 1, None);

    let cue = "00:00:00.000 --> 00:00:00.040\nBonjour Kroma\n\n";
    assert_eq!(vtt, Some(format!("WEBVTT\n\n{cue}")));
}

#[test]
fn a_known_language_is_asked_for_ahead_of_the_first_word() {
    let model = model_saying(&[
        "Kroma",
        "Kroma",
        "<|0.00|>",
        "Bonjour",
        "<|0.02|>",
        "<|endoftext|>",
    ]);

    let vtt = heard(model.path(), 1, Some("fr"));

    let cue = "00:00:00.000 --> 00:00:00.020\nBonjour\n\n";
    assert_eq!(vtt, Some(format!("WEBVTT\n\n{cue}")));
}

#[test]
fn a_language_the_model_lacks_is_left_to_the_model() {
    let model = model_saying(&SENTENCE);

    assert_eq!(
        heard(model.path(), 1, Some("xx")),
        heard(model.path(), 1, None)
    );
}

#[test]
fn each_30_seconds_are_heard_apart_and_reported() {
    let model = model_saying(&SENTENCE);
    let steps = RefCell::new(Vec::new());
    let on_progress = |done, total| steps.borrow_mut().push((done, total));

    let pcm = silence(model.path(), 31);
    let vtt = transcribe(model.path(), pcm, None, &on_progress, &|| false).unwrap();

    assert!(vtt.contains("\n00:00:30.000 --> 00:00:30.040\n"), "{vtt}");
    assert_eq!(steps.into_inner(), [(0, 2), (1, 2), (2, 2)]);
}

#[test]
fn a_model_that_never_ends_is_stopped() {
    let model = model_saying(&["<|notimestamps|>"]);

    assert_eq!(heard(model.path(), 1, None).as_deref(), Some("WEBVTT\n\n"));
}

#[test]
fn a_transcription_stops_at_the_word_it_is_cancelled_on() {
    let model = model_saying(&SENTENCE);
    let asked = Cell::new(0);
    let cancelled = || asked.replace(asked.get() + 1) == 2;

    let vtt = transcribe(
        model.path(),
        silence(model.path(), 1),
        None,
        &|_, _| {},
        &cancelled,
    );

    assert_eq!(vtt, None);
    assert_eq!(asked.get(), 3);
}

#[test]
fn a_model_with_a_file_missing_transcribes_nothing() {
    let model = model_saying(&SENTENCE);
    std::fs::remove_file(model.path().join("tokenizer.json")).unwrap();

    assert_eq!(heard(model.path(), 1, None), None);
}

/// Confirms the selected device (Metal/CUDA when built for it) actually runs
/// the ops the greedy decoder relies on matmul, argmax, and a host readback.
/// Run with `cargo test --features whisper-metal -- --ignored gpu_ops`.
#[test]
#[ignore]
fn gpu_ops_run_on_selected_device() {
    let d = best_device();
    let a = Tensor::randn(0f32, 1f32, (2, 4), &d).unwrap();
    let b = Tensor::randn(0f32, 1f32, (4, 3), &d).unwrap();
    let c = a.matmul(&b).unwrap();
    let _ = c.argmax(1).unwrap().to_vec1::<u32>().unwrap();
    println!(
        "whisper device ok: is_metal={} is_cuda={}",
        d.is_metal(),
        d.is_cuda()
    );
    assert!(
        d.is_metal() || d.is_cuda(),
        "expected a GPU device under whisper-metal/cuda"
    );
}
