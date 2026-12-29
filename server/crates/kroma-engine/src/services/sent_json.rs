//! A JSON body held to be sent again and again, with each compressed form a
//! client asks for made once.

use std::io::Write;
use std::sync::OnceLock;

use anyhow::Result;
use bytes::Bytes;
use flate2::Compression;
use flate2::write::GzEncoder;
use serde::Serialize;

struct Effort {
    gzip: u32,
    brotli: i32,
}

const HELD: Effort = Effort { gzip: 6, brotli: 4 };
const PASSING: Effort = Effort { gzip: 4, brotli: 2 };
const LARGEST_WINDOW: i32 = 22;

/// How a body travels, as `Content-Encoding` names it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Encoding {
    Identity,
    Gzip,
    Brotli,
}

impl Encoding {
    /// The `Content-Encoding` value, or none for the body as it is.
    pub fn header(self) -> Option<&'static str> {
        match self {
            Encoding::Identity => None,
            Encoding::Gzip => Some("gzip"),
            Encoding::Brotli => Some("br"),
        }
    }
}

/// `body` in `encoding`, for the one answer it is sent in: half the work of a
/// held body's, for the same size within a tenth. Blocking: a large body takes
/// milliseconds.
pub fn compressed_once(body: Bytes, encoding: Encoding) -> Bytes {
    match encoding {
        Encoding::Identity => body,
        Encoding::Gzip => gzip(&body, &PASSING),
        Encoding::Brotli => brotli(&body, &PASSING),
    }
}

/// A JSON body as it is sent, with its gzip and brotli forms each made the
/// first time a client asks for it and kept beside it.
pub struct SentJson {
    json: Bytes,
    effort: &'static Effort,
    gzip: OnceLock<Bytes>,
    brotli: OnceLock<Bytes>,
}

impl SentJson {
    /// `value` as JSON.
    pub fn of(value: &impl Serialize) -> Result<Self> {
        Ok(Self::new(serde_json::to_vec(value)?))
    }

    /// `value` as JSON, compressed like [`compressed_once`]: for a body made
    /// again every few seconds while somebody plays a film.
    pub fn soon_made_again(value: &impl Serialize) -> Result<Self> {
        let effort = &PASSING;
        Ok(Self {
            effort,
            ..Self::of(value)?
        })
    }

    pub fn new(json: Vec<u8>) -> Self {
        Self {
            json: Bytes::from(json),
            effort: &HELD,
            gzip: OnceLock::new(),
            brotli: OnceLock::new(),
        }
    }

    /// The body in `encoding`, compressed now if nobody asked for that form
    /// before. Blocking: a large body takes milliseconds to compress.
    pub fn in_encoding(&self, encoding: Encoding) -> Bytes {
        match encoding {
            Encoding::Identity => self.json.clone(),
            Encoding::Gzip => self
                .gzip
                .get_or_init(|| gzip(&self.json, self.effort))
                .clone(),
            Encoding::Brotli => self
                .brotli
                .get_or_init(|| brotli(&self.json, self.effort))
                .clone(),
        }
    }

    /// Whether the body is held in `encoding` already.
    pub fn holds(&self, encoding: Encoding) -> bool {
        match encoding {
            Encoding::Identity => true,
            Encoding::Gzip => self.gzip.get().is_some(),
            Encoding::Brotli => self.brotli.get().is_some(),
        }
    }

    /// The same body with every compressed form made now, so no caller
    /// waits for one.
    pub fn in_every_encoding(self) -> Self {
        self.in_encoding(Encoding::Gzip);
        self.in_encoding(Encoding::Brotli);
        self
    }
}

fn gzip(body: &[u8], effort: &Effort) -> Bytes {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::new(effort.gzip));
    let written = encoder.write_all(body).and_then(|()| encoder.finish());
    Bytes::from(written.expect("compressing into memory cannot fail"))
}

fn brotli(body: &[u8], effort: &Effort) -> Bytes {
    let params = brotli::enc::BrotliEncoderParams {
        quality: effort.brotli,
        lgwin: window_over(body.len()),
        size_hint: body.len(),
        ..Default::default()
    };
    let mut compressed = Vec::new();
    brotli::BrotliCompress(&mut &body[..], &mut compressed, &params)
        .expect("compressing into memory cannot fail");
    Bytes::from(compressed)
}

fn window_over(len: usize) -> i32 {
    let bits = usize::BITS - (len + 16).leading_zeros();
    i32::try_from(bits).map_or(LARGEST_WINDOW, |bits| bits.clamp(10, LARGEST_WINDOW))
}

#[cfg(test)]
mod tests;
