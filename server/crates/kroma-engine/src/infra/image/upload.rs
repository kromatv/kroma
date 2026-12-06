use std::path::Path;

use kroma_media::tmp_file::unique_tmp;

use super::encode::{encode_upload, Picture};
use super::scratch::finalize;
use super::{images_dir, PUBLIC_PREFIX};

/// Stores an uploaded image as a content-addressed WebP, returning its public
/// path. `max_width`, if given, caps the stored master in pixels (shrinking
/// only) so an oversized upload doesn't fill the cache with pixels nothing
/// ever draws. `name_prefix` namespaces the stored file inside the shared
/// image dir, so one caller's uploads can be listed apart from the rest. Only
/// a PNG, JPEG, GIF, WebP or BMP picture is read, and as what its signature
/// says it is; anything else is `None` before a byte is written.
pub fn store_upload(
    data_dir: &Path,
    bytes: &[u8],
    max_width: Option<u32>,
    name_prefix: &str,
) -> Option<String> {
    let format = still_format(bytes)?;
    let dir = images_dir(data_dir);
    std::fs::create_dir_all(&dir).ok()?;

    // Hash covers the cap too: the same photo stored for two different caps
    // is two different images, so reusing one hash would serve the wrong crop.
    let name = match max_width {
        Some(w) => format!("{name_prefix}{}-w{w}.webp", content_hash(bytes)),
        None => format!("{name_prefix}{}.webp", content_hash(bytes)),
    };
    let out = dir.join(&name);
    if !out.exists() {
        // cwebp/ffmpeg read from disk, not stdin, so the raw bytes go to a temp
        // file first.
        let src_tmp = unique_tmp(&out);
        if std::fs::write(&src_tmp, bytes).is_err() {
            let _ = std::fs::remove_file(&src_tmp);
            return None;
        }
        let out_tmp = unique_tmp(&out);
        let ok = encode_upload(Picture::read_as(&src_tmp, format), &out_tmp, max_width)
            && out_tmp.exists();
        let _ = std::fs::remove_file(&src_tmp);
        if !ok {
            let _ = std::fs::remove_file(&out_tmp);
            return None;
        }
        finalize(&out_tmp, &out)?;
    }
    Some(format!("{PUBLIC_PREFIX}{name}"))
}

fn still_format(bytes: &[u8]) -> Option<&'static str> {
    let riff_webp = bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP".as_slice());
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png_pipe")
    } else if bytes.starts_with(b"\xFF\xD8\xFF") {
        Some("jpeg_pipe")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("gif")
    } else if riff_webp {
        Some("webp_pipe")
    } else if bytes.starts_with(b"BM") {
        Some("bmp_pipe")
    } else {
        None
    }
}

fn content_hash(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    let mut h = Sha256::new();
    h.update(bytes);
    hex::encode(h.finalize())[..16].to_string()
}
