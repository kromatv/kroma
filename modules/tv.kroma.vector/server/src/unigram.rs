use std::collections::HashMap;
use std::path::{Path, PathBuf};

use kroma::serde::Deserialize;
use tokenizers::{AddedToken, Model, Result, Token, Trainer};

const UNKNOWN_PENALTY: f64 = 10.0;

#[derive(Deserialize)]
#[serde(crate = "kroma::serde")]
struct Saved {
    #[serde(rename = "type")]
    kind: String,
    vocab: Vec<(String, f64)>,
    unk_id: Option<usize>,
    #[serde(default)]
    byte_fallback: bool,
}

#[derive(Deserialize)]
#[serde(crate = "kroma::serde", try_from = "Saved")]
pub(crate) struct Unigram {
    pieces: HashMap<Box<str>, (u32, f64)>,
    count: usize,
    longest: usize,
    unknown: u32,
    unknown_score: f64,
}

impl Saved {
    fn unknown(&self) -> std::result::Result<u32, String> {
        match self.unk_id {
            Some(id) if id < self.vocab.len() && self.kind == "Unigram" && !self.byte_fallback => {
                Ok(id as u32)
            }
            _ => Err(format!(
                "a {} model with unk_id {:?} and byte_fallback {}",
                self.kind, self.unk_id, self.byte_fallback
            )),
        }
    }

    fn lowest_score(&self) -> f64 {
        self.vocab
            .iter()
            .map(|(_, score)| *score)
            .fold(f64::INFINITY, f64::min)
    }
}

impl TryFrom<Saved> for Unigram {
    type Error = String;

    fn try_from(saved: Saved) -> std::result::Result<Self, String> {
        let unknown = saved.unknown()?;
        let unknown_score = saved.lowest_score() - UNKNOWN_PENALTY;
        let count = saved.vocab.len();
        let longest = saved.vocab.iter().map(|(piece, _)| piece.len()).max();
        let pieces = saved
            .vocab
            .into_iter()
            .zip(0u32..)
            .map(|((piece, score), id)| (piece.into_boxed_str(), (id, score)))
            .collect();
        Ok(Self {
            pieces,
            count,
            longest: longest.unwrap_or(0),
            unknown,
            unknown_score,
        })
    }
}

#[derive(Clone, Copy, Default)]
struct Step {
    id: u32,
    score: f64,
    from: Option<usize>,
}

impl Step {
    fn offer(&mut self, id: u32, score: f64, from: usize) {
        if self.from.is_none() || score > self.score {
            *self = Self {
                id,
                score,
                from: Some(from),
            };
        }
    }
}

impl Unigram {
    fn best_steps(&self, sentence: &str) -> Vec<Step> {
        let mut steps = vec![Step::default(); sentence.len() + 1];
        for (start, first) in sentence.char_indices() {
            let here = steps[start].score;
            let single = start + first.len_utf8();
            let mut has_single = false;
            for end in self.ends(sentence, start) {
                if let Some(&(id, score)) = self.pieces.get(&sentence[start..end]) {
                    steps[end].offer(id, score + here, start);
                    has_single |= end == single;
                }
            }
            if !has_single {
                steps[single].offer(self.unknown, self.unknown_score + here, start);
            }
        }
        steps
    }

    fn ends<'a>(&self, sentence: &'a str, start: usize) -> impl Iterator<Item = usize> + 'a {
        let longest = self.longest;
        sentence[start..]
            .char_indices()
            .map(move |(at, c)| start + at + c.len_utf8())
            .take_while(move |end| end - start <= longest)
    }

    fn spans(&self, sentence: &str) -> Vec<(usize, usize)> {
        let steps = self.best_steps(sentence);
        let mut spans = Vec::new();
        let mut unknown_until = None;
        let mut end = sentence.len();
        while let Some(start) = steps[end].from {
            if steps[end].id == self.unknown {
                unknown_until.get_or_insert(end);
            } else {
                spans.extend(unknown_until.take().map(|until| (end, until)));
                spans.push((start, end));
            }
            end = start;
        }
        spans.extend(unknown_until.map(|until| (0, until)));
        spans.reverse();
        spans
    }
}

impl Model for Unigram {
    type Trainer = Untrainable;

    fn tokenize(&self, sentence: &str) -> Result<Vec<Token>> {
        let tokens = self.spans(sentence).into_iter().map(|(start, end)| {
            let value = &sentence[start..end];
            let id = self.token_to_id(value).unwrap_or(self.unknown);
            Token::new(id, value.to_owned(), (start, end))
        });
        Ok(tokens.collect())
    }

    fn token_to_id(&self, token: &str) -> Option<u32> {
        self.pieces.get(token).map(|&(id, _)| id)
    }

    fn id_to_token(&self, id: u32) -> Option<String> {
        self.pieces
            .iter()
            .find(|(_, &(at, _))| at == id)
            .map(|(piece, _)| piece.to_string())
    }

    fn get_vocab(&self) -> HashMap<String, u32> {
        self.pieces
            .iter()
            .map(|(piece, &(id, _))| (piece.to_string(), id))
            .collect()
    }

    fn get_vocab_size(&self) -> usize {
        self.count
    }

    fn save(&self, _: &Path, _: Option<&str>) -> Result<Vec<PathBuf>> {
        Err("the embedder only reads its tokenizer".into())
    }

    fn get_trainer(&self) -> Untrainable {
        Untrainable
    }
}

pub(crate) struct Untrainable;

impl Trainer for Untrainable {
    type Model = Unigram;

    fn should_show_progress(&self) -> bool {
        false
    }

    fn train(&self, _: &mut Unigram) -> Result<Vec<AddedToken>> {
        Err("the embedder never trains its tokenizer".into())
    }

    fn feed<I, S, F>(&mut self, _: I, _: F) -> Result<()>
    where
        I: Iterator<Item = S> + Send,
        S: AsRef<str> + Send,
        F: Fn(&str) -> Result<Vec<String>> + Sync,
    {
        Err("the embedder never trains its tokenizer".into())
    }
}

#[cfg(test)]
mod tests;
