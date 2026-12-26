//! Whichever module answers the `transcriber` point, as the subtitle service's
//! transcription step. Transcription is long-running, so progress and
//! cancellation ride a shared DB row rather than the buffered HTTP call.
//!
//! Nothing here implements a trait the engine declared: the engine takes a
//! closure, and [`TranscriberClient::step`] is what the composition root hands
//! it. A module answers JSON and knows nothing about this file.

mod progress;

use std::sync::mpsc::{Receiver, RecvTimeoutError, channel};
use std::time::Duration;

use kroma_db::Pool;
use kroma_engine::services::subtitles::TranscribeJob;
use kroma_module_host::Resolver;
use serde_json::{Value, json};

use progress::ProgressRow;

const LOOK_EVERY: Duration = Duration::from_millis(250);
const LONGEST_SECS: u32 = 3 * 60 * 60;

/// Talks to that module over the point bridge instead of transcribing
/// in-process, so a heavy model and its Metal/CUDA deps run out of the core.
/// The call blocks on a helper thread while the calling one follows the
/// progress row, because a job's callbacks are bound to its thread.
pub struct TranscriberClient {
    resolve: Resolver,
    pool: Pool,
}

impl TranscriberClient {
    pub fn new(resolve: Resolver, pool: Pool) -> Self {
        Self { resolve, pool }
    }

    /// Whether a transcriber is currently running (the point resolves).
    pub fn available(&self) -> bool {
        (self.resolve)().is_some()
    }

    /// The transcription step, in the shape `subtitles::generate` takes.
    pub fn step(&self) -> impl Fn(TranscribeJob<'_>) -> Option<String> + '_ {
        move |job| self.run(&job)
    }

    fn run(&self, job: &TranscribeJob<'_>) -> Option<String> {
        let endpoint = (self.resolve)()?;
        let mut row = ProgressRow::open(&self.pool, job.track);
        let answer = asked(endpoint, ask_of(job, row.id()));
        loop {
            row.follow(job);
            match answer.recv_timeout(LOOK_EVERY) {
                Ok(text) => return text,
                Err(RecvTimeoutError::Disconnected) => return None,
                Err(RecvTimeoutError::Timeout) => {}
            }
        }
    }
}

fn ask_of(job: &TranscribeJob<'_>, job_id: &str) -> Value {
    json!({
        "job_id": job_id,
        "data_dir": job.data_dir.to_string_lossy(),
        "model_spec": job.model_spec,
        "input": job.input.to_string_lossy(),
        "track": job.track,
        "lang": job.lang,
    })
}

fn asked((base, token): (String, String), ask: Value) -> Receiver<Option<String>> {
    let (answered, answer) = channel();
    std::thread::spawn(move || {
        let text = kroma_http::Loopback::new()
            .header("authorization", format!("Bearer {token}"))
            .max_time(LONGEST_SECS)
            .post_json(&format!("{base}/_port/transcriber/transcribe"), &ask)
            .and_then(kroma_http::Response::ensure_ok)
            .and_then(|response| response.json::<Option<String>>());
        let _ = answered.send(text.ok().flatten());
    });
    answer
}

#[cfg(test)]
mod tests;
