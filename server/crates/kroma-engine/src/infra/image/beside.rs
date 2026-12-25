use std::path::Path;

use kroma_media::tmp_file::publish;
use kroma_primitives::{file_stamp, short_hash};

use super::encode::{encode_webp, Picture, Webp};

/// What the name of every cached picture kept in a media folder starts with.
pub const BESIDE_PREFIX: &str = "beside-";

/// The name a picture kept in a media folder is cached under. It follows the
/// picture's path, size and time of change, so an edited picture gets a new
/// name and an unchanged one keeps its own. `None` when the picture cannot be
/// read.
pub fn beside_name(picture: &Path) -> Option<String> {
    let stamp = file_stamp(picture)?;
    Some(format!("{BESIDE_PREFIX}{}.webp", short_hash(&stamp)))
}

/// Caches `picture` at `out` as a WebP no wider than `max_width`. Whether
/// `out` holds it now: false when the picture cannot be read or encoded.
pub fn cache_picture_beside(picture: &Path, out: &Path, max_width: u32) -> bool {
    let encode = |tmp: &Path| encode_webp(Picture::at(picture), tmp, Webp::within(Some(max_width)));
    out.exists() || (picture.is_file() && publish(out, encode))
}

#[cfg(test)]
mod tests;
