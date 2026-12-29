//! The pictures a video carries inside it, a Matroska attachment or an MP4
//! cover, kept as its title's art behind the ones beside its files: a film's
//! poster, backdrop and logo, an episode's thumbnail. They are picked when the
//! file is probed and cached then, through the media gate, so showing one reads
//! the video again only once its cached copy was cleared.

use std::path::Path;

use kroma_media::ffmpeg_gate::{self, Footprint};

use crate::db::art_beside::{BACKDROP, LOGO, POSTER, STILL};
use crate::db::art_embedded::{self, Picture};
use crate::infra::events::ServerEvent;
use crate::infra::image::{self, Attached, PUBLIC_PREFIX};
use crate::infra::probe::{probe_attached_pictures, AttachedPicture, Probing};
use crate::services::art_beside::max_width;
use crate::state::SharedState;

const POSTERS: [&str; 6] = ["poster", "folder", "cover", "default", "movie", "show"];
const BACKDROPS: [&str; 4] = ["backdrop", "fanart", "background", "art"];
const LOGOS: [&str; 2] = ["logo", "clearlogo"];
const THUMBS: [&str; 1] = ["thumb"];
const NAMED: [&[&str]; 4] = [&POSTERS, &BACKDROPS, &LOGOS, &THUMBS];
const SHORTEST_LONGER_SIDE: u32 = 400;

/// A video file a probe read: its row, and where it is.
#[derive(Debug, Clone, Copy)]
pub struct Video<'a> {
    pub file_id: &'a str,
    pub path: &'a Path,
}

impl<'a> Video<'a> {
    pub fn of(file_id: &'a str, path: &'a str) -> Self {
        Self {
            file_id,
            path: Path::new(path),
        }
    }
}

type Picked<'a> = (&'static str, &'a AttachedPicture);

fn pick(pictures: &[AttachedPicture], episode: bool) -> Vec<Picked<'_>> {
    let picked = if episode {
        vec![(STILL, still(pictures))]
    } else {
        vec![
            (POSTER, poster(pictures)),
            (BACKDROP, backdrop(pictures)),
            (LOGO, first(pictures, |p| named(p, &LOGOS))),
        ]
    };
    picked
        .into_iter()
        .filter_map(|(role, picture)| Some((role, picture?)))
        .collect()
}

fn poster(pictures: &[AttachedPicture]) -> Option<&AttachedPicture> {
    first(pictures, |p| named(p, &POSTERS) && !wide(p))
        .or_else(|| first(pictures, |p| !has_a_role(p) && !wide(p)))
}

fn backdrop(pictures: &[AttachedPicture]) -> Option<&AttachedPicture> {
    first(pictures, |p| named(p, &BACKDROPS) && wide(p))
}

fn still(pictures: &[AttachedPicture]) -> Option<&AttachedPicture> {
    first(pictures, |p| named(p, &THUMBS) && wide(p))
        .or_else(|| first(pictures, |p| !named(p, &LOGOS) && wide(p)))
}

fn first(
    pictures: &[AttachedPicture],
    wanted: impl Fn(&AttachedPicture) -> bool,
) -> Option<&AttachedPicture> {
    pictures
        .iter()
        .filter(|p| p.width.max(p.height) >= SHORTEST_LONGER_SIDE)
        .find(|p| wanted(p))
}

fn named(picture: &AttachedPicture, names: &[&str]) -> bool {
    let stem = picture
        .name
        .as_deref()
        .and_then(|name| Path::new(name).file_stem())
        .map(|stem| stem.to_string_lossy().to_lowercase());
    stem.is_some_and(|stem| names.contains(&stem.as_str()))
}

fn has_a_role(picture: &AttachedPicture) -> bool {
    NAMED.iter().any(|names| named(picture, names))
}

fn wide(picture: &AttachedPicture) -> bool {
    picture.width > picture.height
}

/// Keeps the pictures `found` inside `video` as its title's art, in place of
/// what an earlier probe kept. A film keeps a poster, a backdrop and a logo,
/// an episode a thumbnail, each picked by its name and its shape and cached
/// first: one that cannot be is left out.
pub fn keep(probing: &Probing, video: Video<'_>, found: &[AttachedPicture]) -> anyhow::Result<()> {
    let episode = !found.is_empty() && art_embedded::of_an_episode(&probing.pool, video.file_id)?;
    let kept: Vec<Picture> = pick(found, episode)
        .into_iter()
        .filter_map(|picked| cache(&probing.images, video, picked))
        .collect();
    art_embedded::replace(&probing.pool, video.file_id, &kept)?;
    Ok(())
}

fn cache(images: &Path, video: Video<'_>, (role, picture): Picked<'_>) -> Option<Picture> {
    let attached = Attached {
        video: video.path,
        stream: picture.stream,
    };
    let name = image::embedded_name(attached)?;
    let cached = extract(attached, &images.join(&name), role);
    cached.then(|| Picture {
        role,
        stream: picture.stream,
        url: format!("{PUBLIC_PREFIX}{name}"),
    })
}

/// Caches the picture inside a video at `out`, as wide as a picture kept as
/// `role` may be, through the media gate. Whether `out` holds it now.
pub fn extract(picture: Attached<'_>, out: &Path, role: &str) -> bool {
    if out.exists() {
        return true;
    }
    let _permit = ffmpeg_gate::acquire(Footprint::LIGHT);
    image::cache_picture_embedded(picture, out, max_width(role))
}

/// Reads, one file at a time through the media gate, the pictures inside every
/// file probed before they were read, and keeps them, then tells clients the
/// library changed. A file ffprobe was stopped on is left for the next run.
pub fn read_the_files_probed_before(state: &SharedState) -> anyhow::Result<()> {
    read_the_unread(&Probing::of(state))
}

fn read_the_unread(probing: &Probing) -> anyhow::Result<()> {
    if !probing.ffprobe.is_available() {
        return Ok(());
    }
    let unread = art_embedded::unread_files(&probing.pool)?;
    for (file_id, path) in &unread {
        read_one(probing, Video::of(file_id, path))?;
    }
    if !unread.is_empty() {
        probing.bus.publish(ServerEvent::LibraryUpdated);
    }
    Ok(())
}

fn read_one(probing: &Probing, video: Video<'_>) -> anyhow::Result<()> {
    let found = {
        let _permit = ffmpeg_gate::acquire(Footprint::LIGHT);
        probe_attached_pictures(video.path)
    };
    found.map_or(Ok(()), |found| keep(probing, video, &found))
}

#[cfg(test)]
mod tests;
