//! Candle Whisper inference: PCM → log-mel → encoder/decoder greedy decode →
//! WebVTT. Adapted from candle-transformers' whisper example, simplified to a
//! greedy decoder with timestamp-delimited cues over 30 s windows. Runs on the
//! Metal / CUDA GPU when the build includes that backend (see [`best_device`]),
//! else the pure-Rust CPU path.

use std::fs::File;
use std::path::Path;

use anyhow::{anyhow, Result};
use candle_core::{DType, Device, IndexOp, Tensor};
use candle_transformers::models::whisper::{self as w, Config};
use tokenizers::Tokenizer;

use crate::cues;
use crate::special::Special;

const SAMPLE_RATE: f64 = 16000.0;
const N_FRAMES: usize = 3000; // 30 s of mel frames (hop 160 @ 16 kHz)
const HOP: f64 = 160.0;
const MAX_TOKENS: usize = 224;

/// Transcribe `pcm` (a file of mono 16 kHz little-endian f32) with the model in
/// `model_dir`. `lang` forces the spoken language (ISO 639-1) when the model is
/// multilingual. `on_progress` reports decoded-window counts; `cancelled` is asked
/// before each window and each decoded token. `None` on failure (logged) or
/// cancellation; the caller reports an error.
pub fn transcribe(
    model_dir: &Path,
    pcm: File,
    lang: Option<&str>,
    on_progress: &dyn Fn(usize, usize),
    cancelled: &dyn Fn() -> bool,
) -> Option<String> {
    let watcher = Watcher {
        on_progress,
        cancelled,
    };
    match Engine::load(model_dir, lang).and_then(|engine| engine.transcribe(pcm, &watcher)) {
        Ok(vtt) => Some(vtt),
        Err(e) => {
            tracing::warn!(error = %format!("{e:#}"), "whisper transcription failed");
            None
        }
    }
}

fn best_device() -> Device {
    match Device::new_metal(0) {
        Ok(d) => {
            tracing::info!("whisper: running on the Metal GPU");
            return d;
        }
        Err(e) => tracing::debug!(error = %e, "whisper: Metal backend unavailable"),
    }
    match Device::new_cuda(0) {
        Ok(d) => {
            tracing::info!("whisper: running on the CUDA GPU");
            return d;
        }
        Err(e) => tracing::debug!(error = %e, "whisper: CUDA backend unavailable"),
    }
    tracing::info!("whisper: running on the CPU");
    Device::Cpu
}

struct Watcher<'a> {
    on_progress: &'a dyn Fn(usize, usize),
    cancelled: &'a dyn Fn() -> bool,
}

impl Watcher<'_> {
    fn ask(&self) -> Result<()> {
        anyhow::ensure!(!(self.cancelled)(), "cancelled");
        Ok(())
    }
}

struct Engine {
    model: w::model::Whisper,
    tokenizer: Tokenizer,
    special: Special,
    device: Device,
    mel_bins: usize,
}

impl Engine {
    fn load(model_dir: &Path, lang: Option<&str>) -> Result<Self> {
        let device = best_device();
        let cfg: Config = serde_json::from_reader(File::open(model_dir.join("config.json"))?)?;
        let tokenizer =
            Tokenizer::from_file(model_dir.join("tokenizer.json")).map_err(|e| anyhow!("{e}"))?;
        let weights = model_dir.join("model.safetensors");
        let vb = kroma_weights::var_builder(&weights, DType::F32, &device)?;
        Ok(Self {
            mel_bins: cfg.num_mel_bins,
            model: w::model::Whisper::load(&vb, cfg)?,
            special: Special::of(&tokenizer, lang)?,
            tokenizer,
            device,
        })
    }

    fn transcribe(mut self, pcm: File, watcher: &Watcher<'_>) -> Result<String> {
        let mel = self.mel_of(pcm)?;
        let n_frames = mel.dim(2)?;
        let total_windows = n_frames.div_ceil(N_FRAMES).max(1);
        let mut out = String::from("WEBVTT\n\n");
        for (index, seek) in (0..n_frames).step_by(N_FRAMES).enumerate() {
            watcher.ask()?;
            (watcher.on_progress)(index, total_windows);
            let window = self.window(&mel, seek)?;
            let tokens = self.decode(&window, watcher)?;
            out.push_str(&self.cues_of(&tokens, seek));
        }
        (watcher.on_progress)(total_windows, total_windows);
        Ok(out)
    }

    fn cues_of(&self, tokens: &[u32], seek: usize) -> String {
        let offset = seek as f64 * HOP / SAMPLE_RATE;
        let text_of = |ids: &[u32]| self.tokenizer.decode(ids, true).unwrap_or_default();
        let heard = tokens.iter().filter_map(|&token| self.special.heard(token));
        cues::of(heard, offset, &text_of)
    }

    fn mel_of(&self, pcm: File) -> Result<Tensor> {
        let samples = usize::try_from(pcm.metadata()?.len())? / size_of::<f32>();
        let mel = crate::mel::log_mel(pcm, samples, self.mel_bins)?;
        let n_frames = mel.len() / self.mel_bins;
        Ok(Tensor::from_vec(
            mel,
            (1, self.mel_bins, n_frames),
            &self.device,
        )?)
    }

    // The 30 s from `seek`, the last one filled up with silence.
    fn window(&self, mel: &Tensor, seek: usize) -> Result<Tensor> {
        let len = (mel.dim(2)? - seek).min(N_FRAMES);
        let heard = mel.narrow(2, seek, len)?;
        if len == N_FRAMES {
            return Ok(heard);
        }
        let silence = (1, self.mel_bins, N_FRAMES - len);
        let silence = Tensor::zeros(silence, DType::F32, &self.device)?;
        Ok(Tensor::cat(&[&heard, &silence], 2)?)
    }

    // Greedily decode one window into its token sequence (seeded prompt + argmax
    // until the end token or `MAX_TOKENS`).
    fn decode(&mut self, window: &Tensor, watcher: &Watcher<'_>) -> Result<Vec<u32>> {
        let features = self.model.encoder.forward(window, true)?;
        let mut tokens = self.special.prompt();
        for i in 0..MAX_TOKENS {
            watcher.ask()?;
            let next = self.next_token(&tokens, &features, i == 0)?;
            if next != self.special.no_timestamps {
                tokens.push(next);
            }
            if next == self.special.end {
                break;
            }
        }
        Ok(tokens)
    }

    // `decoder.forward` returns hidden states (1, seq, d_model); the vocab logits
    // come from the SEPARATE `final_linear` projection (candle keeps them apart).
    // Project the LAST position to (1, 1, vocab) and argmax that - argmaxing the raw
    // hidden states only ever indexes < d_model, so it never reaches the end and
    // timestamp tokens and no cues are emitted.
    fn next_token(&mut self, tokens: &[u32], features: &Tensor, flush: bool) -> Result<u32> {
        let decoder = &mut self.model.decoder;
        let tokens = Tensor::new(tokens, &self.device)?.unsqueeze(0)?;
        let hidden = decoder.forward(&tokens, features, flush)?;
        let last = hidden.narrow(1, hidden.dim(1)? - 1, 1)?;
        likeliest(&decoder.final_linear(&last)?)
    }
}

fn likeliest(logits: &Tensor) -> Result<u32> {
    Ok(logits.i((0, 0))?.argmax(0)?.to_scalar::<u32>()?)
}

#[cfg(test)]
mod tests;
