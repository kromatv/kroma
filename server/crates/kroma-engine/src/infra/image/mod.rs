//! Local WebP cache for remote (TMDB) artwork: downloaded once and transcoded
//! via `ffmpeg` into `<data>/images/`. Falls back to the original remote URL
//! if caching fails.

mod ahead;
mod beside;
mod cache;
mod embedded;
mod encode;
mod ink;
mod link;
mod localize;
mod pack;
mod rendition;
mod sized;
mod small;
mod upload;
mod webp_header;

pub use ahead::{named_in, read_named_ahead};
pub use beside::{beside_name, cache_picture_beside, BESIDE_PREFIX};
pub use cache::{cache_remote, cached_width, is_copy_of, local_art_missing};
pub use embedded::{cache_picture_embedded, embedded_name, Attached, EMBEDDED_PREFIX};
pub(crate) use encode::{encode_webp, Picture, Webp};
pub use ink::{logo_on, redrawn, Ground};
pub use link::fetch_link;
pub use localize::{localize, localize_title_art};
pub use pack::{batches_within, drop_copies, left_alone, put_beside_others, read_picture, Batch};
pub use rendition::{card_base_png, card_logo_png, jpeg_rendition};
pub use sized::{
    cut_files, forget_sized_rendition, held_files, held_sized_rendition, hold_cut_renditions,
    make_sized_rendition_behind, master_at, sized_rendition, SizedRendition, WIDTHS,
};
pub use small::small_copy;
pub use upload::store_upload;

use std::path::{Path, PathBuf};

#[cfg(test)]
pub(crate) mod test_support;
#[cfg(test)]
pub(crate) mod test_server;
#[cfg(test)]
mod tests;

/// Served by `GET /api/images/:name`.
pub const PUBLIC_PREFIX: &str = "/api/images/";

pub fn images_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("images")
}

/// Whether `name` is the cached name of a picture kept from the media: one
/// beside a title's files, or one inside a video.
pub fn kept_from_the_media(name: &str) -> bool {
    [BESIDE_PREFIX, EMBEDDED_PREFIX]
        .iter()
        .any(|prefix| name.starts_with(prefix))
}
