//! AI subtitle translation: translate a WebVTT track into another language using
//! the app's configured LLM providers in failover order. Timestamps are preserved
//! verbatim; only cue text is translated, in batches.

mod backends;
mod batch;

#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;

use std::sync::atomic::{AtomicUsize, Ordering};

use tracing::info;

use crate::infra::workers::share_out;
use crate::services::settings::Settings;
use crate::services::subtitles::progress::Handle;

use backends::{build_backends, Translator};

struct Cue {
    timing: String,
    text: String,
}

fn parse_cues(vtt: &str) -> Vec<Cue> {
    let mut lines = vtt.lines().peekable();
    let mut cues = Vec::new();
    while let Some(timing) = lines.find(|line| is_timing(line)) {
        let said = |line: &&str| !line.trim().is_empty() && !is_timing(line);
        let text: Vec<&str> = std::iter::from_fn(|| lines.next_if(said)).collect();
        cues.push(Cue {
            timing: timing.trim().to_string(),
            text: text.join("\n"),
        });
    }
    cues
}

fn is_timing(line: &str) -> bool {
    line.contains("-->")
}

const BATCH: usize = 24;
const PARALLEL: usize = 4;

/// Translates `vtt` into `target_lang`, batching cue text through the configured
/// LLM providers with failover. `Err` carries why nothing could be translated at
/// all; a partial translation is still `Ok`. Blocking - call off-thread.
pub fn translate_vtt(
    settings: &Settings,
    vtt: &str,
    target_lang: &str,
    handle: &Handle,
) -> Result<String, String> {
    let translator = Translator::new(build_backends(settings), target_lang);
    if translator.backends.is_empty() {
        return Err("no LLM provider configured (set one on the admin IA page)".to_string());
    }
    let cues = parse_cues(vtt);
    if cues.is_empty() {
        return Err("the source subtitle had no cues to translate".to_string());
    }
    let batches: Vec<&[Cue]> = cues.chunks(BATCH).collect();
    let answers = translate_all(&translator, &batches, handle);
    if handle.cancelled() {
        return Err("cancelled".to_string());
    }
    let failed = answers.iter().filter(|answer| answer.is_err()).count();
    info!(batches = batches.len(), failed, "subtitle translate: done");
    match answers.iter().find_map(|answer| answer.as_ref().err()) {
        Some(why) if failed == batches.len() => Err(why.clone()),
        _ => Ok(reassemble_vtt(&batches, &answers)),
    }
}

type Answer = Result<Vec<Option<String>>, String>;

fn translate_all(translator: &Translator, batches: &[&[Cue]], handle: &Handle) -> Vec<Answer> {
    let total = batches.iter().map(|batch| batch.len()).sum();
    info!(cues = total, "subtitle translate: starting");
    handle.progress(0, total);
    let done = AtomicUsize::new(0);
    share_out(batches, PARALLEL, |batch| {
        if handle.cancelled() {
            return Err("cancelled".to_string());
        }
        let answer = translator.translate(batch);
        let read = done.fetch_add(batch.len(), Ordering::Relaxed) + batch.len();
        handle.progress(read, total);
        answer
    })
}

fn reassemble_vtt(batches: &[&[Cue]], answers: &[Answer]) -> String {
    let mut out = String::from("WEBVTT\n\n");
    for (batch, answer) in batches.iter().zip(answers) {
        for (i, cue) in batch.iter().enumerate() {
            let line = answer
                .as_ref()
                .ok()
                .and_then(|lines| lines.get(i)?.as_deref())
                .filter(|line| !line.is_empty())
                .unwrap_or(&cue.text);
            out.push_str(&format!("{}\n{}\n\n", cue.timing, line.trim()));
        }
    }
    out
}
