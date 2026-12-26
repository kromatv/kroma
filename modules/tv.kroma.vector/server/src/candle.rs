//! Multilingual semantic-embedding backend Cargo feature `semantic`.
//!
//! Loads a BERT-architecture sentence model (config.json + tokenizer.json +
//! model.safetensors) from the folder `crate::model` places it in, and
//! mean-pools its token embeddings into a 384-d vector. CPU only.
//!
//! Chosen model: **`paraphrase-multilingual-MiniLM-L12-v2`** (384-d, 12 layers,
//! ~470 MB). Libraries are often non-English (ours has French overviews), and an
//! English-only model (`all-MiniLM-L6-v2`) collapsed every query returned the
//! same handful of items. A *multilingual* model maps FR docs + EN/FR queries into
//! one space; verified on the live library (christmas → Nightmare Before Christmas
//! / Elf / Krampus; heist → Heat / Le Cercle rouge). Keep the phrase bank in
//! ENGLISH English queries outperform French against this model.
//!
//! Build notes: candle stays on its pure-Rust `gemm` backend (no mkl/accelerate/
//! cuda) and `tokenizers` on `fancy-regex`, since a component holds no C. Any
//! BERT-arch sentence model in the dir works, but `dim()` assumes 384-d output.

use std::path::Path;

use anyhow::{Context, Error, Result};
use candle_core::{Device, Module, Tensor};
use candle_nn::{embedding, Embedding};
use candle_transformers::models::bert::{BertEncoder, Config, DTYPE};
use candle_transformers::models::with_tracing::{layer_norm, LayerNorm};
use kroma_weights::Rows;
use tokenizers::{
    DecoderWrapper, NormalizerWrapper, PostProcessorWrapper, PreTokenizerWrapper, TokenizerImpl,
};

use super::Embedder;
use crate::unigram::Unigram;

type Tokenizer = TokenizerImpl<
    Unigram,
    NormalizerWrapper,
    PreTokenizerWrapper,
    PostProcessorWrapper,
    DecoderWrapper,
>;

const WORDS: &str = "embeddings.word_embeddings.weight";

pub(crate) const MINILM_DIMENSIONS: usize = 384;
// Calibrated on the live library with paraphrase-multilingual-MiniLM-L12:
// genuine themed matches score ~0.45–0.66, so ~0.38 keeps them while a
// query the library can't satisfy (best hit below it) drops the row.
pub(crate) const MINILM_RELEVANCE_FLOOR: f32 = 0.38;

pub struct MiniLmEmbedder {
    words: Rows,
    positions: Embedding,
    token_types: Embedding,
    norm: LayerNorm,
    encoder: BertEncoder,
    tokenizer: Tokenizer,
    device: Device,
}

impl MiniLmEmbedder {
    /// Load the model from `dir`, which holds `config.json`, `tokenizer.json`
    /// and `model.safetensors`.
    pub fn load(dir: &Path) -> Result<Self> {
        let device = Device::Cpu;

        let config: Config = serde_json::from_str(
            &std::fs::read_to_string(dir.join("config.json")).context("read config.json")?,
        )
        .context("parse config.json")?;

        let tokenizer = Tokenizer::from_file(dir.join("tokenizer.json"))
            .map_err(|e| anyhow::anyhow!("load tokenizer.json: {e}"))?;

        let weights = dir.join("model.safetensors");
        let words = Rows::open(&weights, WORDS).context("read the word table")?;
        anyhow::ensure!(
            words.width() == config.hidden_size,
            "the word table is {} wide, the model {}",
            words.width(),
            config.hidden_size
        );
        let vb =
            kroma_weights::var_builder(&weights, DTYPE, &device).context("read safetensors")?;
        let embeddings = vb.pp("embeddings");
        Ok(Self {
            words,
            positions: embedding(
                config.max_position_embeddings,
                config.hidden_size,
                embeddings.pp("position_embeddings"),
            )?,
            token_types: embedding(
                config.type_vocab_size,
                config.hidden_size,
                embeddings.pp("token_type_embeddings"),
            )?,
            norm: layer_norm(
                config.hidden_size,
                config.layer_norm_eps,
                embeddings.pp("LayerNorm"),
            )?,
            encoder: BertEncoder::load(vb.pp("encoder"), &config).context("build BERT")?,
            tokenizer,
            device,
        })
    }

    fn sequence(&self, ids: &[u32]) -> Result<Tensor> {
        let tokens = Tensor::new(ids, &self.device)?.unsqueeze(0)?;
        let words = self.words.gather(ids, &self.device)?.unsqueeze(0)?;
        let token_types = self.token_types.forward(&tokens.zeros_like()?)?;
        let positions = Tensor::new(&(0..ids.len() as u32).collect::<Vec<_>>()[..], &self.device)?;
        let embedded =
            (&words + token_types)?.broadcast_add(&self.positions.forward(&positions)?)?;
        let embedded = self.norm.forward(&embedded)?;
        let mask = tokens
            .ones_like()?
            .unsqueeze(1)?
            .unsqueeze(1)?
            .to_dtype(DTYPE)?;
        let mask = (mask.ones_like()? - &mask)?
            .broadcast_mul(&Tensor::try_from(f32::MIN)?.to_dtype(DTYPE)?)?;
        Ok(self.encoder.forward(&embedded, &mask)?)
    }

    fn embed_inner(&self, text: &str) -> Result<Vec<f32>> {
        let enc = self
            .tokenizer
            .encode(text, true)
            .map_err(Error::from_boxed)?;

        // [1, seq_len, 384] → mean-pool over the sequence → [384].
        let out = self.sequence(enc.get_ids())?;
        let pooled = out.mean(1)?.squeeze(0)?;
        let mut v: Vec<f32> = pooled.to_vec1()?;
        super::l2_normalize(&mut v);
        Ok(v)
    }
}

impl Embedder for MiniLmEmbedder {
    fn dim(&self) -> usize {
        MINILM_DIMENSIONS
    }

    fn relevance_floor(&self) -> f32 {
        MINILM_RELEVANCE_FLOOR
    }

    fn embed(&self, text: &str) -> Vec<f32> {
        // Never poison the enrichment pass on a single bad input: log and return
        // a zero vector (which scores 0 against everything and is simply ignored).
        match self.embed_inner(text) {
            Ok(v) => v,
            Err(err) => {
                tracing::warn!(error = %err, "MiniLM embed failed; using zero vector");
                vec![0.0; self.dim()]
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use kroma::testing::temp_dir;

    use super::*;
    use crate::tiny::{write_model, FILES};

    #[test]
    fn the_rows_read_off_the_file_give_what_candles_bert_model_gives() {
        let dir = temp_dir("vector-tiny");
        let reference = write_model(dir.path());
        let embedder = MiniLmEmbedder::load(dir.path()).unwrap();
        let ids = [2, 3, 0];
        let tokens = Tensor::new(&[ids], &Device::Cpu).unwrap();
        let ones = tokens.ones_like().unwrap();

        let gathered = embedder.sequence(&ids).unwrap();

        let expected = reference
            .forward(&tokens, &tokens.zeros_like().unwrap(), Some(&ones))
            .unwrap();
        assert_eq!(
            gathered.to_vec3::<f32>().unwrap(),
            expected.to_vec3::<f32>().unwrap()
        );
    }

    #[test]
    fn a_text_is_a_unit_vector_and_one_too_long_for_the_model_scores_nothing() {
        let dir = temp_dir("vector-tiny");
        write_model(dir.path());
        let embedder = MiniLmEmbedder::load(dir.path()).unwrap();

        let film = embedder.embed("a heist film");
        let too_long = embedder.embed("a heist film a heist film");

        let length = film.iter().map(|x| x * x).sum::<f32>().sqrt();
        assert_eq!((film.len(), embedder.dim()), (384, 384));
        assert_eq!(embedder.relevance_floor(), MINILM_RELEVANCE_FLOOR);
        assert!((length - 1.0).abs() < 1e-3, "{length}");
        assert_eq!(too_long, vec![0.0; 384]);
    }

    #[test]
    fn a_model_missing_a_part_is_refused_naming_the_part() {
        let dir = temp_dir("vector-tiny");
        write_model(dir.path());
        let refused = |file: &str, text: &str| {
            let kept = std::fs::read(dir.path().join(file)).unwrap();
            std::fs::write(dir.path().join(file), text).unwrap();
            let refusal = MiniLmEmbedder::load(dir.path()).err().unwrap();
            std::fs::write(dir.path().join(file), kept).unwrap();
            format!("{refusal:#}")
        };
        let config = std::fs::read_to_string(dir.path().join(FILES[0])).unwrap();

        assert!(refused(FILES[0], "{}").starts_with("parse config.json"));
        assert!(refused(FILES[1], "{}").starts_with("load tokenizer.json"));
        assert!(refused(FILES[2], "").starts_with("read the word table"));
        assert_eq!(
            refused(FILES[0], &config.replace("384", "8")),
            "the word table is 384 wide, the model 8"
        );
    }
}
