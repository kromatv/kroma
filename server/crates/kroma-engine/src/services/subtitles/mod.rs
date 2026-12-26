//! On-device subtitle generation (transcription, LLM translation), producing
//! WebVTT cached under `<data>/subs/downloaded/` and recorded in the DB. Both
//! are blocking and report progress through a [`progress::Handle`].
//!
//! Transcription itself is NOT here, and has no type here either: the caller
//! passes a [`Transcribe`] step, which the composition root points at whichever
//! module answers the `transcriber` point. This crate declares what a generation
//! is and what it does with the text, never who produced it.

pub mod progress;
mod translate;
mod vtt;

use std::path::{Path, PathBuf};

use kroma_primitives::language::language_code;

use crate::db::{self, DownloadedSub};
use crate::state::AppState;

pub use progress::{Admission, GenRegistry, GenRequest, Handle};
pub use vtt::to_vtt;

const SHORTEST_VTT: usize = 16;
const NOTHING_HEARD: &str = "transcription produced no text (wrong audio track, or the model failed to load; see server logs)";

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum GenMode {
    Transcribe,
    Translate,
}

impl GenMode {
    pub fn parse(s: &str) -> GenMode {
        match s {
            "translate" => GenMode::Translate,
            _ => GenMode::Transcribe,
        }
    }

    /// `"transcribe"` or `"translate"`, as a generation is listed.
    pub fn name(self) -> &'static str {
        self.names().0
    }

    /// The id of the track a generation of `target_lang` for `item_id` writes,
    /// replacing whatever track holds that id.
    pub fn track_id(self, item_id: &str, target_lang: &str) -> String {
        stable_id(item_id, self.provider(), target_lang)
    }

    fn provider(self) -> &'static str {
        self.names().1
    }

    fn names(self) -> (&'static str, &'static str) {
        match self {
            GenMode::Transcribe => ("transcribe", "whisper"),
            GenMode::Translate => ("translate", "translate"),
        }
    }
}

/// Whisper model tier; maps to a multilingual candle model auto-downloaded on
/// first use.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Quality {
    Fast,
    Balanced,
    Accurate,
}

impl Quality {
    pub fn parse(s: &str) -> Quality {
        match s {
            "fast" => Quality::Fast,
            "accurate" => Quality::Accurate,
            _ => Quality::Balanced,
        }
    }

    // Multilingual variants only, so spoken-language forcing works for
    // non-English content.
    fn model(self) -> &'static str {
        match self {
            Quality::Fast => "openai/whisper-tiny",
            Quality::Balanced => "openai/whisper-base",
            Quality::Accurate => "openai/whisper-small",
        }
    }
}

/// A generation request, resolved server-side: the client never uploads audio or
/// subtitle text.
pub struct GenSpec {
    pub item_id: String,
    /// The film's own file.
    pub input: PathBuf,
    pub mode: GenMode,
    // Display label, e.g. "Français" - not a language code.
    pub target_lang: String,
    // Spoken language to force (name or code); `None` auto-detects.
    pub spoken_lang: Option<String>,
    pub quality: Quality,
    // Audio-relative track index.
    pub audio_track: u32,
    pub source_vtt: Option<String>,
}

/// One audio track to turn into text, with the hooks this generation owns: the
/// progress it reports and the flag it watches for a cancel.
pub struct TranscribeJob<'a> {
    pub data_dir: &'a Path,
    /// The model the quality tier asked for, as the answering module spells it.
    pub model_spec: &'a str,
    pub input: &'a Path,
    /// Audio-relative track index.
    pub track: u32,
    /// ISO code of the spoken language, `None` to let the module detect it.
    pub lang: Option<&'a str>,
    pub on_stage: &'a dyn Fn(&str),
    pub on_progress: &'a dyn Fn(usize, usize),
    pub cancel: &'a std::sync::atomic::AtomicBool,
}

/// The transcription step. `None` means nothing produced text (no module answers,
/// or the one that does failed), and the generation fails with a reason rather
/// than writing an empty subtitle.
pub type Transcribe<'a> = &'a dyn Fn(TranscribeJob<'_>) -> Option<String>;

/// A generation ready to run: what to write, how to hear it, and where its
/// progress is told.
pub struct Generation<'a> {
    pub state: &'a AppState,
    pub spec: GenSpec,
    pub handle: &'a Handle,
    pub transcribe: Transcribe<'a>,
}

impl Generation<'_> {
    /// Run it to completion, caching and recording the WebVTT. `Err` carries why
    /// it failed so the caller can show it instead of a blank "generation
    /// failed". Blocking - call off the async runtime.
    pub fn run(&self) -> Result<DownloadedSub, String> {
        let vtt = match self.spec.mode {
            GenMode::Transcribe => self.transcribed()?,
            GenMode::Translate => self.translated()?,
        };
        if vtt.len() < SHORTEST_VTT {
            return Err("the generated subtitle came out empty".to_string());
        }
        let sub = self.cached(&vtt)?;
        let recorded = db::insert_downloaded_sub(&self.state.db, &sub);
        recorded.map_err(|e| format!("could not record the subtitle in the database: {e}"))?;
        Ok(sub)
    }

    fn transcribed(&self) -> Result<String, String> {
        let heard = (self.transcribe)(TranscribeJob {
            data_dir: &self.state.config.data_dir,
            model_spec: self.spec.quality.model(),
            input: &self.spec.input,
            track: self.spec.audio_track,
            lang: self.spec.spoken_lang.as_deref().and_then(iso_code),
            on_stage: &|stage| self.handle.stage(stage),
            on_progress: &|done, total| self.handle.progress(done, total),
            cancel: &self.handle.cancel_flag(),
        });
        heard.ok_or_else(|| NOTHING_HEARD.to_string())
    }

    fn translated(&self) -> Result<String, String> {
        self.handle.stage("translate");
        let source = self
            .spec
            .source_vtt
            .as_deref()
            .ok_or("no source subtitle track to translate from")?;
        translate::translate_vtt(
            &self.state.settings,
            source,
            &self.spec.target_lang,
            self.handle,
        )
    }

    fn cached(&self, vtt: &str) -> Result<DownloadedSub, String> {
        let GenSpec {
            mode,
            item_id,
            target_lang,
            ..
        } = &self.spec;
        let id = mode.track_id(item_id, target_lang);
        let dir = downloaded_dir(&self.state.config.data_dir);
        let made = std::fs::create_dir_all(&dir);
        made.map_err(|e| format!("could not create the subtitle cache dir: {e}"))?;
        let path = dir.join(format!("{id}.vtt"));
        let written = std::fs::write(&path, vtt);
        written.map_err(|e| format!("could not write the subtitle file: {e}"))?;
        Ok(DownloadedSub {
            id,
            item_id: item_id.clone(),
            language: iso_code(target_lang).map(str::to_string),
            label: target_lang.clone(),
            provider: mode.provider().to_string(),
            path: path.to_string_lossy().into_owned(),
        })
    }
}

/// Where the WebVTT of a generated or downloaded subtitle is kept.
pub fn downloaded_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("subs").join("downloaded")
}

// Deterministic, so re-generating the same language replaces rather than duplicates.
fn stable_id(item_id: &str, provider: &str, target_lang: &str) -> String {
    use std::hash::{Hash, Hasher};
    let mut h = std::collections::hash_map::DefaultHasher::new();
    item_id.hash(&mut h);
    provider.hash(&mut h);
    target_lang.to_lowercase().hash(&mut h);
    format!("dl{:016x}", h.finish())
}

fn iso_code(label: &str) -> Option<&'static str> {
    language_code(label.trim())
}

#[cfg(test)]
mod tests;
