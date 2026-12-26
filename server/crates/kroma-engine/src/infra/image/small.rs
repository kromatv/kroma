use std::path::Path;

use kroma_media::tmp_file::with_tmp;

use super::encode::{encode_webp, Picture, Webp};

/// The picture at `src` as a WebP of `width` pixels at most, made to be looked
/// at for a moment. It is not kept on disk. `None` when nothing could read it.
pub fn small_copy(src: &Path, width: u32) -> Option<Vec<u8>> {
    let asked = Webp {
        quality: "50",
        width: Some(width),
        ..Webp::POSTER
    };
    with_tmp(&src.with_extension("webp"), |tmp| {
        encode_webp(Picture::at(src), tmp, asked)
            .then(|| std::fs::read(tmp).ok())
            .flatten()
    })
}
