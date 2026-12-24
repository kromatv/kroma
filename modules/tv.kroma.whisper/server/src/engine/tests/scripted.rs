use std::collections::HashMap;
use std::fs::File;
use std::path::Path;

use candle_core::{DType, Device, Tensor};
use candle_transformers::models::whisper::model::Whisper;
use kroma::testing::{temp_dir, TempDir};

const WORDS: [&str; 10] = [
    "<|startoftranscript|>",
    "<|fr|>",
    "<|transcribe|>",
    "<|notimestamps|>",
    "<|endoftext|>",
    "Bonjour",
    "Kroma",
    "<|0.00|>",
    "<|0.02|>",
    "<|0.04|>",
];
const STEPS: usize = 8;

/// A Whisper of one layer that says `script` whatever it hears: the token after
/// each position is the one its position embedding points at.
pub fn model_saying(script: &[&str]) -> TempDir {
    let dir = temp_dir("whisper-model");
    let at = |name: &str| dir.path().join(name);
    std::fs::write(at("config.json"), config().to_string()).unwrap();
    std::fs::write(at("tokenizer.json"), tokenizer().to_string()).unwrap();
    candle_core::safetensors::save(&weights(script), at("model.safetensors")).unwrap();
    dir
}

fn config() -> serde_json::Value {
    serde_json::json!({
        "num_mel_bins": 80, "max_source_positions": 1500, "d_model": STEPS,
        "encoder_attention_heads": 1, "encoder_layers": 1, "vocab_size": WORDS.len(),
        "max_target_positions": STEPS, "decoder_attention_heads": 1, "decoder_layers": 1,
        "suppress_tokens": [],
    })
}

fn tokenizer() -> serde_json::Value {
    let vocab: HashMap<_, _> = WORDS
        .iter()
        .enumerate()
        .map(|(id, word)| (word, id))
        .collect();
    serde_json::json!({
        "version": "1.0", "added_tokens": [],
        "model": { "type": "WordLevel", "vocab": vocab, "unk_token": "Kroma" },
    })
}

fn weights(script: &[&str]) -> HashMap<String, Tensor> {
    let map = candle_nn::VarMap::new();
    let vb = candle_nn::VarBuilder::from_varmap(&map, DType::F32, &Device::Cpu);
    let config = serde_json::from_value(config()).unwrap();
    Whisper::load(&vb, config).unwrap();
    let vars = map.data().lock().unwrap();
    let mut weights: HashMap<String, Tensor> = vars
        .iter()
        .map(|(name, var)| (name.clone(), blank(name, var)))
        .collect();
    let (points, words) = steps(script);
    weights.insert("model.decoder.embed_positions.weight".into(), points);
    weights.insert("model.decoder.embed_tokens.weight".into(), words);
    weights
}

fn blank(name: &str, weight: &Tensor) -> Tensor {
    if name.ends_with("layer_norm.weight") {
        return weight.ones_like().unwrap();
    }
    weight.zeros_like().unwrap()
}

// The position and the word embeddings, one dimension a step.
fn steps(script: &[&str]) -> (Tensor, Tensor) {
    let mut points = vec![0f32; STEPS * STEPS];
    let mut words = vec![0f32; WORDS.len() * STEPS];
    for (step, said) in script.iter().enumerate() {
        let id = WORDS.iter().position(|word| word == said).unwrap();
        points[step * STEPS + step] = 100.0;
        words[id * STEPS + step] = 1.0;
    }
    let points = Tensor::from_vec(points, (STEPS, STEPS), &Device::Cpu).unwrap();
    let words = Tensor::from_vec(words, (WORDS.len(), STEPS), &Device::Cpu).unwrap();
    (points, words)
}

/// The PCM of `seconds` of silence, kept in `dir`.
pub fn silence(dir: &Path, seconds: usize) -> File {
    let path = dir.join("speech.pcm");
    std::fs::write(&path, vec![0; seconds * 16_000 * size_of::<f32>()]).unwrap();
    File::open(path).unwrap()
}
