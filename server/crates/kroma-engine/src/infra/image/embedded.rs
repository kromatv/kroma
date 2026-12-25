use std::path::Path;

use kroma_media::tmp_file::{publish, with_tmp};
use kroma_primitives::short_hash;

use super::beside::file_key;
use super::encode::{encode_webp, still, Picture, Webp};

/// What the name of every cached picture found inside a video starts with.
pub const EMBEDDED_PREFIX: &str = "embedded-";

/// A picture inside a video: the video, and the picture's stream in it.
#[derive(Debug, Clone, Copy)]
pub struct Attached<'a> {
    pub video: &'a Path,
    pub stream: u32,
}

/// The name a picture inside a video is cached under. It follows the video's
/// path, size and time of change and the picture's stream, so a replaced video
/// gets new names. `None` when the video cannot be read.
pub fn embedded_name(picture: Attached<'_>) -> Option<String> {
    let key = format!("{}|{}", file_key(picture.video)?, picture.stream);
    Some(format!("{EMBEDDED_PREFIX}{}.webp", short_hash(&key)))
}

/// Caches `picture` at `out` as a WebP no wider than `max_width`. Whether
/// `out` holds it now: false when the picture cannot be read or encoded.
pub fn cache_picture_embedded(picture: Attached<'_>, out: &Path, max_width: u32) -> bool {
    let stream = format!("0:{}", picture.stream);
    let encode = |tmp: &Path| {
        with_tmp(&out.with_extension("png"), |drawn| {
            still(Picture::at(picture.video), &["-map", &stream], drawn)
                && encode_webp(Picture::at(drawn), tmp, Webp::within(Some(max_width)))
        })
    };
    out.exists() || publish(out, encode)
}

#[cfg(test)]
mod tests;
