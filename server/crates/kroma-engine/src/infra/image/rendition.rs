use std::path::{Path, PathBuf};

use kroma_media::tmp_file::publish;

use super::encode::{still, Picture};
use super::images_dir;

/// A title logo (alpha preserved), scaled to fit ≤300×120 (`scale` 1) or
/// ≤600×240 (`scale` 2, the Apple TV Top Shelf card) and cached as
/// `<name>.logo.png` / `<name>.logo2x.png`.
pub fn card_logo_png(data_dir: &Path, name: &str, scale: u32) -> Option<PathBuf> {
    let dir = images_dir(data_dir);
    let (w, h, sfx) = if scale >= 2 {
        (600, 240, "2x")
    } else {
        (300, 120, "")
    };
    rendition(
        &dir.join(name),
        dir.join(format!("{name}.logo{sfx}.png")),
        &[
            "-vf",
            &format!("scale={w}:{h}:force_original_aspect_ratio=decrease"),
        ],
    )
}

/// 16:9 cover-fit PNG of a cached WebP (tiny-skia decodes PNG, not WebP):
/// 640×360 at `scale` 1 (Smart Hub tiles), 1280×720 at `scale` 2 (Apple TV Top
/// Shelf). Cached as `<hash>.webp.card.png` / `<hash>.webp.card2x.png`.
pub fn card_base_png(data_dir: &Path, webp_name: &str, scale: u32) -> Option<PathBuf> {
    let dir = images_dir(data_dir);
    let (w, h, sfx) = if scale >= 2 {
        (1280, 720, "2x")
    } else {
        (640, 360, "")
    };
    rendition(
        &dir.join(webp_name),
        dir.join(format!("{webp_name}.card{sfx}.png")),
        &[
            "-vf",
            &format!("scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"),
        ],
    )
}

/// JPEG rendition of a cached WebP, scaled to 360px tall: Samsung TV Smart Hub
/// preview tiles accept only PNG/JPG, max 360 KB, height ≤360px.
#[tracing::instrument(level = "trace", skip_all)]
pub fn jpeg_rendition(data_dir: &Path, webp_name: &str) -> Option<PathBuf> {
    let dir = images_dir(data_dir);
    rendition(
        &dir.join(webp_name),
        dir.join(format!("{webp_name}.jpg")),
        &["-vf", "scale=-2:360:flags=lanczos", "-q:v", "3"],
    )
}

pub(super) fn rendition(src: &Path, out: PathBuf, how: &[&str]) -> Option<PathBuf> {
    let cut = |tmp: &Path| still(Picture::at(src), how, tmp);
    (src.exists() && (out.exists() || publish(&out, cut))).then_some(out)
}
