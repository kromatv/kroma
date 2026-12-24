//! The token ids that steer Whisper rather than spell a word.

use anyhow::{anyhow, Result};
use tokenizers::Tokenizer;

use crate::cues::Heard;

// What one step of a timestamp token is worth, in seconds.
const TICK: f64 = 0.02;

pub struct Special {
    start: u32,
    transcribe: u32,
    lang: Option<u32>,
    pub end: u32,
    pub no_timestamps: u32,
    first_time: u32,
}

impl Special {
    /// `lang` forces the spoken language when the model is multilingual (the token
    /// exists): the prompt `[start, <|lang|>, <|transcribe|>]` skips Whisper's
    /// language detection and keeps timestamps on. English-only models lack the
    /// token and transparently fall back to auto-detect.
    pub fn of(tokenizer: &Tokenizer, lang: Option<&str>) -> Result<Self> {
        let id = |token: &str| {
            tokenizer
                .token_to_id(token)
                .ok_or_else(|| anyhow!("missing token {token}"))
        };
        Ok(Self {
            start: id("<|startoftranscript|>")?,
            end: id("<|endoftext|>")?,
            transcribe: id("<|transcribe|>")?,
            no_timestamps: id("<|notimestamps|>")?,
            first_time: id("<|0.00|>")?,
            lang: lang.and_then(|code| tokenizer.token_to_id(&format!("<|{code}|>"))),
        })
    }

    pub fn prompt(&self) -> Vec<u32> {
        match self.lang {
            Some(lang) => vec![self.start, lang, self.transcribe],
            None => vec![self.start],
        }
    }

    /// What `token` says, or `None` when it only steers.
    pub fn heard(&self, token: u32) -> Option<Heard> {
        if token >= self.first_time {
            return Some(Heard::Time(f64::from(token - self.first_time) * TICK));
        }
        let steers = [self.start, self.transcribe, self.end, self.no_timestamps];
        let steers = steers.contains(&token) || self.lang == Some(token);
        (!steers).then_some(Heard::Word(token))
    }
}
