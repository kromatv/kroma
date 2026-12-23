use std::path::Path;

use kroma_module_host::service;

use super::{Admitted, source};
use crate::boot::transcriber::TranscriberClient;
use crate::db::DownloadedSub;
use crate::services::subtitles::{self, GenMode, GenSpec, Handle, Quality};
use crate::state::SharedState;

/// A generation the registry admitted. It runs off the request path: finding what
/// to translate alone can take as long as an ffmpeg extraction, and the client
/// polls the registry meanwhile.
pub(super) struct Running {
    pub(super) state: SharedState,
    pub(super) admitted: Admitted,
    pub(super) handle: Handle,
}

impl Running {
    pub(super) async fn finish(self) {
        match self.source().await {
            Ok(source_vtt) => {
                let _ = tokio::task::spawn_blocking(move || {
                    self.settle(self.generated(source_vtt));
                })
                .await;
            }
            Err(reason) => self.handle.fail(&reason),
        }
    }

    async fn source(&self) -> Result<Option<String>, String> {
        match self.admitted.mode {
            GenMode::Translate => source::webvtt(&self.state, &self.admitted).await.map(Some),
            GenMode::Transcribe => Ok(None),
        }
    }

    fn generated(&self, source_vtt: Option<String>) -> Result<DownloadedSub, String> {
        let transcriber = service::<TranscriberClient>(&self.state)
            .ok_or("no transcription module is installed")?;
        let transcribe = transcriber.step();
        subtitles::generate(
            &self.state.settings,
            &self.state.config.data_dir,
            &self.state.db,
            &self.admitted.item_id,
            Path::new(&self.admitted.abs),
            &self.spec(source_vtt),
            &self.handle,
            &transcribe,
        )
    }

    fn spec(&self, source_vtt: Option<String>) -> GenSpec {
        let Admitted {
            req,
            mode,
            target_lang,
            ..
        } = &self.admitted;
        GenSpec {
            mode: *mode,
            target_lang: target_lang.clone(),
            spoken_lang: req.spoken_lang.clone().filter(|s| !s.trim().is_empty()),
            quality: Quality::parse(req.quality.as_deref().unwrap_or("balanced")),
            audio_track: req.audio_track.unwrap_or(0),
            source_vtt,
        }
    }

    fn settle(&self, generated: Result<DownloadedSub, String>) {
        match generated {
            Ok(sub) => self.handle.done(&sub.id),
            Err(_) if self.handle.cancelled() => self.handle.fail("cancelled"),
            Err(reason) => {
                tracing::warn!(
                    item = %self.admitted.item_id,
                    mode = self.admitted.mode.name(),
                    "subtitle generation failed: {reason}"
                );
                self.handle.fail(&reason);
            }
        }
    }
}
