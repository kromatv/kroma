use super::*;

fn from_tmdb() -> Metadata {
    Metadata {
        countries: vec!["US".into()],
        original_language: Some("en".into()),
        ..fetched()
    }
}

#[test]
fn the_countries_language_and_runtime_written_replace_the_provider_s() {
    let edit = TitleEdit {
        countries: Some(vec!["FR".into(), "Belgium".into()]),
        original_language: Some("fr".into()),
        runtime: Some(171),
        ..Default::default()
    };

    let (_, _, metadata) = written(&edit, Some(from_tmdb()));

    let meta = metadata.expect("the fetched record");
    assert_eq!(meta.countries, vec!["FR", "Belgium"]);
    assert_eq!(meta.original_language.as_deref(), Some("fr"));
    assert_eq!(meta.runtime, Some(171));
}

#[test]
fn an_edit_without_them_keeps_the_provider_s_countries_and_language() {
    let edit = TitleEdit {
        title: Some("Heat".into()),
        ..Default::default()
    };

    let (_, _, metadata) = written(&edit, Some(from_tmdb()));

    let meta = metadata.expect("the fetched record");
    assert_eq!(meta.countries, vec!["US"]);
    assert_eq!(meta.original_language.as_deref(), Some("en"));
    assert_eq!(meta.runtime, None);
}

#[test]
fn a_runtime_written_for_a_title_never_matched_gives_it_a_record() {
    let edit = TitleEdit {
        runtime: Some(94),
        ..Default::default()
    };

    let (_, _, metadata) = written(&edit, None);

    assert_eq!(metadata.and_then(|meta| meta.runtime), Some(94));
}

#[test]
fn a_runtime_of_no_minutes_is_left_blank() {
    let lasting = |minutes: u32| TitleEdit {
        runtime: Some(minutes),
        ..Default::default()
    };

    let kept = [0, 1].map(|minutes| lasting(minutes).tidied().runtime);

    assert_eq!(kept, [None, Some(1)]);
}

fn speaks(text: &str) -> bool {
    let edit = TitleEdit {
        original_language: Some(text.to_string()),
        ..Default::default()
    };
    edit.fits()
}

#[test]
fn a_language_is_a_tag_of_two_or_three_letters_and_its_subtags() {
    let tags = ["en", "yue", "pt-BR", "zh-Hant-HK", "es-419"];
    let not_tags = ["English", "e", "en_US", "en-", "fr-abcdefghi", "日本語", ""];

    let spoken = tags.into_iter().all(speaks);
    let unspoken = not_tags.into_iter().any(speaks);

    assert!(spoken);
    assert!(!unspoken);
}

#[test]
fn a_language_tag_runs_to_thirty_five_characters() {
    let longest = "de-Latn-DE-1996-x-goethe-phonetic-1";

    assert_eq!(longest.len(), 35);
    assert!(speaks(longest));
    assert!(!speaks(&format!("{longest}2")));
}
