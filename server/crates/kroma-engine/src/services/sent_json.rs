//! A JSON body held to be sent again and again, with each compressed form a
//! client asks for made once.

use std::io::Write;
use std::sync::OnceLock;

use bytes::Bytes;
use flate2::Compression;
use flate2::write::GzEncoder;

const GZIP_LEVEL: u32 = 6;
const BROTLI_QUALITY: i32 = 4;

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

/// A JSON body as it is sent, with its gzip and brotli forms each made the
/// first time a client asks for it and kept beside it. The levels are those a
/// response compressed on the way out gets, so a held body is the same bytes.
pub struct SentJson {
    json: Bytes,
    gzip: OnceLock<Bytes>,
    brotli: OnceLock<Bytes>,
}

impl SentJson {
    pub fn new(json: Vec<u8>) -> Self {
        Self {
            json: Bytes::from(json),
            gzip: OnceLock::new(),
            brotli: OnceLock::new(),
        }
    }

    /// The body in `encoding`, compressed now if nobody asked for that form
    /// before. Blocking: a large body takes milliseconds to compress.
    pub fn in_encoding(&self, encoding: Encoding) -> Bytes {
        match encoding {
            Encoding::Identity => self.json.clone(),
            Encoding::Gzip => self.gzip.get_or_init(|| gzip(&self.json)).clone(),
            Encoding::Brotli => self.brotli.get_or_init(|| brotli(&self.json)).clone(),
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

fn gzip(json: &[u8]) -> Bytes {
    let mut encoder = GzEncoder::new(Vec::new(), Compression::new(GZIP_LEVEL));
    let written = encoder.write_all(json).and_then(|()| encoder.finish());
    Bytes::from(written.expect("compressing into memory cannot fail"))
}

fn brotli(json: &[u8]) -> Bytes {
    let params = brotli::enc::BrotliEncoderParams {
        quality: BROTLI_QUALITY,
        size_hint: json.len(),
        ..Default::default()
    };
    let mut compressed = Vec::new();
    brotli::BrotliCompress(&mut &json[..], &mut compressed, &params)
        .expect("compressing into memory cannot fail");
    Bytes::from(compressed)
}

#[cfg(test)]
mod tests;
