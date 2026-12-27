use std::path::Path;

use candle_core::{DType, Device};
use candle_nn::{VarBuilder, VarMap};
use candle_transformers::models::bert::{BertModel, Config};
use kroma::serde_json::{from_value, json, Value};

use crate::candle::MINILM_DIMENSIONS;

pub(crate) const FILES: [&str; 3] = ["config.json", "tokenizer.json", "model.safetensors"];

fn config() -> Value {
    json!({
        "vocab_size": 4, "hidden_size": MINILM_DIMENSIONS, "num_hidden_layers": 1,
        "num_attention_heads": 2, "intermediate_size": 4, "hidden_act": "gelu",
        "hidden_dropout_prob": 0.0, "max_position_embeddings": 4, "type_vocab_size": 1,
        "initializer_range": 0.02, "layer_norm_eps": 1e-12, "pad_token_id": 0
    })
}

/// A model of four words and one layer, its weights drawn at random, in the
/// three files MiniLM comes in. Returns the reference reading of its weights.
pub(crate) fn write_model(dir: &Path) -> BertModel {
    let tokenizer = json!({
        "version": "1.0", "added_tokens": [], "pre_tokenizer": { "type": "WhitespaceSplit" },
        "model": {
            "type": "Unigram", "unk_id": 0,
            "vocab": [["<unk>", 0.0], ["a", -1.0], ["heist", -1.0], ["film", -1.0]]
        }
    });
    let weights = VarMap::new();
    let builder = VarBuilder::from_varmap(&weights, DType::F32, &Device::Cpu);
    let shape: Config = from_value(config()).unwrap();
    let reference = BertModel::load(builder, &shape).unwrap();
    std::fs::create_dir_all(dir).unwrap();
    std::fs::write(dir.join(FILES[0]), config().to_string()).unwrap();
    std::fs::write(dir.join(FILES[1]), tokenizer.to_string()).unwrap();
    weights.save(dir.join(FILES[2])).unwrap();
    reference
}
