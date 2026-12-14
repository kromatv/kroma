use std::path::Path;
use std::process::Command;

use kroma_media::input;
use kroma_media::tmp_file::unique_tmp;
use kroma_primitives::short_hash;

use super::beside::{cache_picture_beside, file_key};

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
    if out.exists() {
        return true;
    }
    if let Some(dir) = out.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let drawn = unique_tmp(&out.with_extension("png"));
    let cached = draw(picture, &drawn) && cache_picture_beside(&drawn, out, max_width);
    let _ = std::fs::remove_file(&drawn);
    cached
}

fn draw(picture: Attached<'_>, out: &Path) -> bool {
    let status = Command::new("ffmpeg")
        .args(["-y", "-loglevel", "error", "-threads", "1"])
        .args(input::file(picture.video))
        .args(["-map", &format!("0:{}", picture.stream)])
        .args(["-frames:v", "1", "-c:v", "png"])
        .arg(out)
        .status();
    matches!(status, Ok(s) if s.success()) && out.is_file()
}

#[cfg(test)]
mod tests;
