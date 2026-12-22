use super::{GenMode, Quality};

#[test]
fn a_track_id_is_the_same_for_the_same_item_mode_and_language() {
    let track = GenMode::Transcribe.track_id("a", "French");

    assert!(track.starts_with("dl"));
    assert_eq!(track, GenMode::Transcribe.track_id("a", "french"));
    assert_ne!(track, GenMode::Transcribe.track_id("a", "English"));
    assert_ne!(track, GenMode::Transcribe.track_id("b", "French"));
    assert_ne!(track, GenMode::Translate.track_id("a", "French"));
}

#[test]
fn a_mode_is_read_and_listed_by_its_name() {
    for (word, mode, name) in [
        ("translate", GenMode::Translate, "translate"),
        ("transcribe", GenMode::Transcribe, "transcribe"),
        ("anything-else", GenMode::Transcribe, "transcribe"),
    ] {
        assert_eq!(GenMode::parse(word), mode, "{word}");
        assert_eq!(mode.name(), name);
    }
}

#[test]
fn a_mode_names_who_made_the_track() {
    assert_eq!(GenMode::Transcribe.provider(), "whisper");
    assert_eq!(GenMode::Translate.provider(), "translate");
}

#[test]
fn a_quality_picks_the_model_and_the_middle_one_is_the_default() {
    for (word, quality, model) in [
        ("fast", Quality::Fast, "openai/whisper-tiny"),
        ("balanced", Quality::Balanced, "openai/whisper-base"),
        ("accurate", Quality::Accurate, "openai/whisper-small"),
        ("bogus", Quality::Balanced, "openai/whisper-base"),
    ] {
        assert_eq!(Quality::parse(word), quality, "{word}");
        assert_eq!(quality.model(), model);
    }
}
