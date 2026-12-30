use std::path::Path;

use kroma_media::tmp_file::{publish, with_tmp};
use kroma_primitives::short_hash;

use super::encode::{encode_webp, Picture, Webp};
use super::webp_header::width_of;
use super::{images_dir, PUBLIC_PREFIX};

pub(super) const MAX_TIME_SECS: u32 = 25;
pub(super) const MAX_ARTWORK_BYTES: u64 = 32 * 1024 * 1024;

/// Ensures a remote image is cached as WebP and returns its public path, or
/// `None` on failure (the caller keeps the provider URL). A path that is
/// already local is returned as it is.
pub fn cache_remote(data_dir: &Path, url: &str) -> Option<String> {
    copied(data_dir, (url, "webp"), |out| {
        with_tmp(out, |fetched| {
            download(url, fetched) && encode_webp(Picture::at(fetched), out, Webp::POSTER)
        })
    })
}

// Kept as the PNG it is, not transcoded: a logo's transparency must survive.
pub(super) fn cache_logo(data_dir: &Path, url: &str) -> Option<String> {
    copied(data_dir, (url, "png"), |out| download(url, out))
}

fn copied(
    data_dir: &Path,
    (url, extension): (&str, &str),
    write: impl FnOnce(&Path) -> bool,
) -> Option<String> {
    if !is_remote(url) {
        return Some(url.to_string());
    }
    let name = format!("{}.{extension}", short_hash(url));
    stored(data_dir, &name, write)
}

pub(super) fn stored(
    data_dir: &Path,
    name: &str,
    write: impl FnOnce(&Path) -> bool,
) -> Option<String> {
    let out = images_dir(data_dir).join(name);
    (out.exists() || publish(&out, write)).then(|| format!("{PUBLIC_PREFIX}{name}"))
}

/// Whether `url` names a cached image whose file is no longer on disk.
pub fn local_art_missing(data_dir: &Path, url: &str) -> bool {
    url.strip_prefix(PUBLIC_PREFIX)
        .is_some_and(|name| !images_dir(data_dir).join(name).exists())
}

/// How wide the cached image `url` names is, or None when it names none on
/// disk, or one that is no WebP.
pub fn cached_width(data_dir: &Path, url: &str) -> Option<u32> {
    let name = url.strip_prefix(PUBLIC_PREFIX)?;
    width_of(&images_dir(data_dir).join(name))
}

/// Whether `shown`, the URL a picture is served under, is the image at `remote`
/// or this server's cached copy of it.
pub fn is_copy_of(shown: &str, remote: &str) -> bool {
    let copy = shown
        .strip_prefix(PUBLIC_PREFIX)
        .and_then(|name| name.split_once('.'));
    shown == remote || copy.is_some_and(|(stem, _)| stem == short_hash(remote))
}

fn is_remote(url: &str) -> bool {
    url.starts_with("http")
}

fn download(remote_url: &str, dest: &Path) -> bool {
    kroma_http::Fetch::new()
        .purpose("artwork")
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_ARTWORK_BYTES)
        .download(remote_url, dest)
        .is_ok_and(|response| response.ensure_ok().is_ok())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_cached_url_whose_file_is_gone_is_missing_and_a_remote_one_never_is() {
        let dir = kroma_testing::temp_dir("image-missing");
        std::fs::create_dir_all(images_dir(dir.path())).unwrap();
        std::fs::write(images_dir(dir.path()).join("here.webp"), b"x").unwrap();

        assert!(!local_art_missing(dir.path(), "/api/images/here.webp"));
        assert!(local_art_missing(dir.path(), "/api/images/gone.webp"));
        assert!(!local_art_missing(dir.path(), "https://img.example/p.jpg"));
    }
}
