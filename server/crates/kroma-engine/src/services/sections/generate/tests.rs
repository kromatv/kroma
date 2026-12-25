use super::genre::canonical_genre;
use super::*;
use crate::i18n;

fn vocab() -> Vec<String> {
    [
        "Action",
        "Adventure",
        "Animation",
        "Comedy",
        "Drama",
        "Fantasy",
        "Horror",
        "Mystery",
        "Science Fiction",
        "Thriller",
    ]
    .iter()
    .map(|g| (*g).to_string())
    .collect()
}

#[test]
fn parses_clean_json() {
    let reply = r#"{"profile":"You love stylish crime.","sections":[
        {"title":"Neon Noir Nights","query":"neon-soaked night crime thriller","reason":"because you love stylish crime"},
        {"title":"Mind Benders","query":"surreal mind-bending science fiction","reason":"you enjoy puzzles"}
    ]}"#;
    let (profile, sections) = parse_response(reply, &vocab()).unwrap();
    assert_eq!(profile, "You love stylish crime.");
    assert_eq!(sections.len(), 2);
    assert_eq!(sections[0].key, "neon-soaked-night-crime-thriller");
    assert_eq!(sections[1].query, "surreal mind-bending science fiction");
}

#[test]
fn a_row_is_named_in_every_language_the_server_serves() {
    let reply = r#"{"sections":[{
        "title":{"fr":"Science-Fiction Epique","en":"Epic Science Fiction"},
        "query":"epic space opera science fiction",
        "reason":{"fr":"parce que vous aimez","en":"because you like"}
    }]}"#;

    let (_, sections) = parse_response(reply, &vocab()).unwrap();

    assert_eq!(sections[0].title.get("fr"), "Science-Fiction Epique");
    assert_eq!(sections[0].title.get("en"), "Epic Science Fiction");
    assert_eq!(sections[0].reason.get("en"), "because you like");
}

#[test]
fn a_row_cached_before_the_model_was_asked_for_more_than_one_language_still_reads() {
    let one: GenSection =
        serde_json::from_str(r#"{"key":"k","title":"Comedies Fantastiques","query":"q"}"#).unwrap();

    assert_eq!(one.title.get("en"), "Comedies Fantastiques");
    assert_eq!(one.reason.get("en"), "");
}

#[test]
fn an_unknown_language_falls_back_rather_than_printing_nothing() {
    let s: GenSection =
        serde_json::from_str(r#"{"key":"k","title":{"fr":"Titre","en":"Title"},"query":"q"}"#)
            .unwrap();

    assert_eq!(s.title.get("de"), s.title.get(i18n::content_locale("de")));
    assert!(!s.title.get("de").is_empty());
}

#[test]
fn the_prompt_asks_for_every_language_the_server_keeps_content_in() {
    let (system, _) = build_prompt("fr", None, &[], &vocab());

    for lang in i18n::content_locales() {
        assert!(
            system.contains(&format!("\"{lang}\":string")),
            "the shape does not ask for {lang}: {system}"
        );
    }
}

#[test]
fn a_genre_the_model_spelled_its_own_way_still_counts() {
    assert_eq!(
        canonical_genre("sci-fi", &vocab()).as_deref(),
        Some("Science Fiction")
    );
    assert_eq!(
        canonical_genre("Comedies", &vocab()).as_deref(),
        Some("Comedy")
    );
    assert_eq!(
        canonical_genre(" horror ", &vocab()).as_deref(),
        Some("Horror")
    );
    assert_eq!(
        canonical_genre("Science Fiction", &vocab()).as_deref(),
        Some("Science Fiction")
    );
    assert_eq!(canonical_genre("nonsense", &vocab()), None);
}

#[test]
fn tolerates_code_fences_and_prose() {
    let reply = "Sure! Here you go:\n```json\n{\"profile\":\"p\",\"sections\":[{\"title\":\"Cozy Classics\",\"query\":\"warm cozy classic comfort films\",\"reason\":\"r\"}]}\n```\nEnjoy!";
    let (_, sections) = parse_response(reply, &vocab()).unwrap();
    assert_eq!(sections.len(), 1);
    assert_eq!(sections[0].title.get("en"), "Cozy Classics");
}

#[test]
fn drops_invalid_and_duplicate_sections() {
    let reply = r#"{"sections":[
        {"title":"","query":"q"},
        {"title":"Action","query":""},
        {"title":"Action Fix","query":"high octane action"},
        {"title":"Action Fix","query":"another action"}
    ]}"#;
    let (_, sections) = parse_response(reply, &vocab()).unwrap();
    assert_eq!(sections.len(), 1);
    assert_eq!(sections[0].key, "high-octane-action");
}

#[test]
fn prompt_carries_groups_and_language() {
    let clusters = vec![Cluster {
        ids: vec!["1".into()],
        titles: vec!["Blade Runner".into()],
        genres: vec!["Science Fiction".into()],
        keywords: vec!["dystopia".into()],
    }];
    let (system, user) = build_prompt("en", Some("prev"), &clusters, &vocab());
    assert!(system.contains("English"));
    assert!(user.contains("Blade Runner"));
    assert!(user.contains("Previous taste profile"));
}

#[test]
fn build_prompt_omits_blank_previous_profile_and_uses_french() {
    let clusters = vec![Cluster {
        ids: vec![],
        titles: vec![],
        genres: vec![],
        keywords: vec![],
    }];
    let (system, user) = build_prompt("fr", Some("   "), &clusters, &vocab());
    assert!(system.contains("French"));
    assert!(!user.contains("Previous taste profile")); // blank prev skipped
    let (_s, user2) = build_prompt("de", None, &clusters, &vocab());
    assert!(!user2.contains("Previous taste profile"));
}

#[test]
fn slug_handles_edges() {
    assert_eq!(slug("Neon Noir Nights"), "neon-noir-nights");
    assert_eq!(slug("  --Hello, World!! --"), "hello-world");
    assert_eq!(slug("café déjà"), "caf-d-j"); // non-ascii chars act as separators
    assert_eq!(slug("!!!"), "");
    assert_eq!(slug(""), "");
}

#[test]
fn the_outermost_object_is_found_or_nothing_is() {
    assert_eq!(
        outermost("prefix {\"a\":1} suffix", ['{', '}']),
        Some("{\"a\":1}")
    );
    assert!(outermost("no braces", ['{', '}']).is_none());
    assert!(outermost("}before{", ['{', '}']).is_none()); // end <= start
}

#[test]
fn parse_response_caps_at_max_sections() {
    let mut secs = String::new();
    for i in 0..10 {
        secs.push_str(&format!(
            "{{\"title\":\"Row {i}\",\"query\":\"vibe {i} words here\"}},"
        ));
    }
    let reply = format!("{{\"sections\":[{}]}}", secs.trim_end_matches(','));
    let (_, sections) = parse_response(&reply, &vocab()).unwrap();
    assert_eq!(sections.len(), MAX_SECTIONS);
}

#[test]
fn parse_response_errors_without_json() {
    assert!(parse_response("no json here", &vocab()).is_err());
}

#[test]
fn a_query_that_slugs_to_nothing_still_gets_a_stable_key() {
    let reply = r#"{"sections":[{"title":"Loud","query":"!!!"},
                                {"title":"Quiet","query":"???"}]}"#;
    let (_, sections) = parse_response(reply, &vocab()).unwrap();
    assert_eq!(sections.len(), 2);
    assert_eq!(sections[0].key, "s1");
    assert_eq!(sections[1].key, "s2");
}

#[test]
fn load_returns_empty_when_no_taste_row() {
    let pool = crate::db::testing::temp_pool("gen-load");
    assert!(load(&pool, "nobody").is_empty());
}

#[test]
fn a_genre_known_by_another_name_is_the_one_the_library_holds() {
    let library = [
        "Animation",
        "Documentary",
        "Family",
        "Science Fiction",
        "Series",
    ]
    .map(str::to_string);
    let held = |said: &str| canonical_genre(said, &library);

    for said in ["SF", "Sci-Fi"] {
        assert_eq!(held(said).as_deref(), Some("Science Fiction"));
    }
    for said in ["Kids", "children", "families"] {
        assert_eq!(held(said).as_deref(), Some("Family"));
    }
    for said in ["anime", "Animated"] {
        assert_eq!(held(said).as_deref(), Some("Animation"));
    }
    assert_eq!(held("docu").as_deref(), Some("Documentary"));
    assert_eq!(held("series").as_deref(), Some("Series"));
}

#[test]
fn a_genre_with_no_letters_is_no_genre() {
    assert_eq!(canonical_genre(" - ", &["!".to_string()]), None);
}

#[test]
fn a_heading_used_twice_and_a_vibe_used_twice_are_each_kept_once() {
    let section = |title: &str, query: &str| serde_json::json!({ "title": title, "query": query, "genres": ["Drama"] });
    let reply = serde_json::json!({ "profile": " Calm. ", "sections": [
        section("Quiet Nights", "slow quiet drama"),
        section("Quiet nights!", "calm evening stories"),
        section("Another Name", "slow, quiet drama"),
        section("", "no heading"),
        section("No vibe", "  "),
        section("Long Days", "calm evening stories"),
        section("Loud Days", "loud summer action"),
    ]});

    let (profile, sections) = parse_response(&reply.to_string(), &vocab()).unwrap();

    let keys: Vec<&str> = sections
        .iter()
        .map(|section| section.key.as_str())
        .collect();
    assert_eq!(profile, "Calm.");
    assert_eq!(keys, ["slow-quiet-drama", "loud-summer-action"]);
}

#[test]
fn a_vibe_that_spells_no_key_is_numbered_by_its_place() {
    let reply = serde_json::json!({ "sections": [
        { "title": "Calm", "query": "calm drama" },
        { "title": "Nuit", "query": "夜" },
    ]});

    let (_, sections) = parse_response(&reply.to_string(), &vocab()).unwrap();

    assert_eq!(sections[1].key, "s2");
}

#[test]
fn the_prompt_hands_back_the_last_profile_and_each_group_in_turn() {
    let group = |title: &str| Cluster {
        ids: Vec::new(),
        titles: vec![title.to_string(), "Heat".to_string()],
        genres: vec!["Crime".to_string()],
        keywords: vec!["heist".to_string()],
    };

    let (_, first) = build_prompt("en", Some("  "), &[group("Ronin")], &vocab());
    let (_, second) = build_prompt(
        "en",
        Some("Loves heists."),
        &[group("Ronin"), group("Thief")],
        &vocab(),
    );

    assert!(!first.contains("Previous taste profile"));
    assert!(second.starts_with("Previous taste profile (refine it): Loves heists.\n\n"));
    assert!(second
        .contains("Group 2: examples = [Thief, Heat]; genres = [Crime]; keywords = [heist]\n"));
    assert!(second.ends_with("\nReturn the JSON now."));
}
