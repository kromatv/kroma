mod modes;

use std::sync::{Arc, Mutex};

use super::*;
use crate::test_support::FakeLlm;

const VTT: &str = "WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nHello there\n\n";

struct Env {
    dir: kroma_testing::TempDir,
    pool: Pool,
    settings: Settings,
}

impl Env {
    fn new() -> Self {
        let dir = kroma_testing::temp_dir("subgen");
        let pool = db::testing::empty_at(&dir.path().join("kroma.db"));
        pool.get()
            .unwrap()
            .execute_batch(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
                 INSERT INTO items (id,kind,title,container,library,added_at)
                 VALUES ('itm-1','movie','Title','mkv','lib','t');",
            )
            .unwrap();
        let settings = Settings::load(&pool);
        Self {
            dir,
            pool,
            settings,
        }
    }

    fn with_llm(answer: &str) -> (Self, FakeLlm) {
        let env = Self::new();
        let llm = FakeLlm::always(answer);
        llm.configure_settings(&env.settings, &env.pool);
        (env, llm)
    }

    fn generate(
        &self,
        spec: &GenSpec,
        transcribe: Transcribe<'_>,
    ) -> Result<DownloadedSub, String> {
        let handle = Arc::new(GenRegistry::default()).start("itm-1", "gen", Some("fr".into()));
        generate(
            &self.settings,
            self.dir.path(),
            &self.pool,
            "itm-1",
            Path::new("/media/itm-1.mkv"),
            spec,
            &handle,
            transcribe,
        )
    }

    fn translate(&self, target: &str) -> Result<DownloadedSub, String> {
        self.generate(&spec(GenMode::Translate, target), &|_| None)
    }

    fn recorded(&self) -> Vec<DownloadedSub> {
        db::downloaded_subs_for_item(&self.pool.get().unwrap(), "itm-1").unwrap()
    }
}

fn spec(mode: GenMode, target: &str) -> GenSpec {
    GenSpec {
        mode,
        target_lang: target.to_string(),
        spoken_lang: Some(" English ".into()),
        quality: Quality::Balanced,
        audio_track: 2,
        source_vtt: matches!(mode, GenMode::Translate).then(|| VTT.to_string()),
    }
}

#[test]
fn a_translation_is_written_to_disk_and_recorded() {
    let (env, _llm) = Env::with_llm("1. Bonjour à tous\n");

    let sub = env.translate("Français").unwrap();

    let written = std::fs::read_to_string(&sub.path).unwrap();
    assert!(written.contains("Bonjour"), "{written}");
    assert_eq!(sub.item_id, "itm-1");
    assert_eq!(sub.language.as_deref(), Some("fr"));
    assert_eq!(sub.label, "Français");
    assert_eq!(sub.provider, "translate");
    assert_eq!(env.recorded()[0].id, sub.id);
    assert_eq!(
        Path::new(&sub.path),
        downloaded_dir(env.dir.path()).join(format!("{}.vtt", sub.id))
    );
}

#[test]
fn a_language_generated_again_replaces_its_track_and_another_adds_one() {
    let (env, _llm) = Env::with_llm("1. Bonjour\n");

    let first = env.translate("Français").unwrap();
    let again = env.translate("Français").unwrap();
    let other = env.translate("Deutsch").unwrap();

    assert_eq!(first.id, again.id);
    assert_ne!(first.id, other.id);
    assert_eq!(env.recorded().len(), 2);
}

#[test]
fn a_language_that_has_no_code_keeps_its_label_alone() {
    let (env, _llm) = Env::with_llm("1. Something\n");

    let sub = env.translate("Klingon").unwrap();

    assert_eq!(sub.language, None);
    assert_eq!(sub.label, "Klingon");
}

#[test]
fn every_language_the_players_offer_has_a_code() {
    for (label, code) in [
        ("Français", "fr"),
        ("English", "en"),
        ("Español", "es"),
        ("Deutsch", "de"),
        ("Italiano", "it"),
        ("Português", "pt"),
        ("Nederlands", "nl"),
        ("Japonais", "ja"),
        ("Coréen", "ko"),
        ("Chinois", "zh"),
        ("Russe", "ru"),
        ("Arabe", "ar"),
    ] {
        assert_eq!(iso_code(label), Some(code), "{label}");
    }
}

#[test]
fn a_translation_with_nothing_to_translate_from_says_so() {
    let env = Env::new();
    let mut spec = spec(GenMode::Translate, "Français");
    spec.source_vtt = None;

    let refused = env.generate(&spec, &|_| None).unwrap_err();

    assert!(refused.contains("no source subtitle"), "{refused}");
}

#[test]
fn a_transcription_asks_for_the_model_the_track_and_the_code_of_the_language() {
    let env = Env::new();
    let asked = Mutex::new(Vec::new());
    let transcribe = |job: TranscribeJob<'_>| {
        asked.lock().unwrap().push((
            job.model_spec.to_string(),
            job.input.to_path_buf(),
            job.track,
            job.lang.map(str::to_string),
        ));
        (job.on_stage)("transcribe");
        (job.on_progress)(1, 1);
        Some(VTT.to_string())
    };

    let sub = env
        .generate(&spec(GenMode::Transcribe, "English"), &transcribe)
        .unwrap();

    assert_eq!(sub.language.as_deref(), Some("en"));
    assert_eq!(sub.provider, "whisper");
    assert_eq!(
        asked.into_inner().unwrap(),
        [(
            Quality::Balanced.model().to_string(),
            PathBuf::from("/media/itm-1.mkv"),
            2,
            Some("en".to_string())
        )]
    );
}

#[test]
fn a_transcription_that_heard_nothing_explains_the_usual_causes() {
    let env = Env::new();

    let failed = env
        .generate(&spec(GenMode::Transcribe, "English"), &|_| None)
        .unwrap_err();

    assert!(failed.contains("audio track"), "{failed}");
    assert!(failed.contains("model"), "{failed}");
}

#[test]
fn a_result_shorter_than_a_subtitle_is_refused() {
    let env = Env::new();
    let spec = spec(GenMode::Transcribe, "English");

    let short = env.generate(&spec, &|_| Some("x".repeat(SHORTEST_VTT - 1)));
    let enough = env.generate(&spec, &|_| Some("x".repeat(SHORTEST_VTT)));

    assert!(short.unwrap_err().contains("empty"));
    assert!(enough.is_ok());
    assert_eq!(env.recorded().len(), 1);
}

#[test]
fn a_translation_with_no_provider_set_up_names_the_reason() {
    let env = Env::new();

    let failed = env.translate("Français").unwrap_err();

    assert!(failed.contains("admin"), "{failed}");
    assert!(env.recorded().is_empty());
}

#[test]
fn a_cache_folder_that_cannot_be_made_is_reported() {
    let env = Env::new();
    std::fs::write(env.dir.path().join("subs"), "a file").unwrap();

    let failed = env
        .generate(&spec(GenMode::Transcribe, "English"), &|_| {
            Some(VTT.to_string())
        })
        .unwrap_err();

    assert!(failed.contains("cache dir"), "{failed}");
    assert!(env.recorded().is_empty());
}
