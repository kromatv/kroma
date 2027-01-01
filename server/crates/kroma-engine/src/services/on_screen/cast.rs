//! Looks at a film for the members of its cast.

use std::path::{Path, PathBuf};

use anyhow::{Result, ensure};
use kroma_on_screen::faces::{self, named};
use kroma_on_screen::span::{Span, joined};

use super::faces::{AT_ONCE, Face, Faces, Model};
use super::pictures::{EVERY_S, Film};
use crate::infra::image::jpeg_rendition;
use crate::model::{CastMember, MediaItem, PersonSeen, Stretch};
use crate::services::jobs::JobContext;

/// Changes whenever the same film, cast and model may give another answer.
pub const EDITION: u32 = 1;

const APART_MS: u64 = 45_000;
const IMAGES: &str = "/api/images/";

/// What reads the faces, and how it is told one person from another.
pub struct Reader<'a> {
    pub faces: &'a Faces,
    pub model: Model,
}

/// The ones of `cast` who are seen in `item`, in the order of the cast, and when.
pub fn seen(
    ctx: &JobContext,
    (item, cast): (&MediaItem, &[CastMember]),
    reader: &Reader,
) -> Result<Vec<PersonSeen>> {
    let portraits = portraits(ctx, cast, reader)?;
    let film = Film::open(ctx, item)?;
    let (mut faces, mut seconds) = (Vec::new(), Vec::new());
    for batch in film.seconds.chunks(AT_ONCE) {
        let (_kept, pictures) = film.pictures(batch)?;
        let files: Vec<&Path> = pictures.iter().map(|picture| picture.file.as_path()).collect();
        for (picture, found) in pictures.iter().zip(reader.faces.read(&files)?) {
            faces.extend(found.into_iter().map(|face| in_picture(seconds.len(), face)));
            seconds.push(picture.second);
        }
    }
    let names = named(&portraits, &faces, reader.model.alike);
    let at = |actor| {
        let theirs = faces.iter().zip(&names).filter(move |(_, name)| **name == Some(actor));
        stretches(theirs.map(|(face, _)| seconds[face.picture]))
    };
    let people = cast.iter().enumerate().map(|(actor, member)| PersonSeen {
        name: member.name.clone(),
        tmdb_id: member.tmdb_id,
        seen: at(actor),
    });
    Ok(people.filter(|person| !person.seen.is_empty()).collect())
}

fn in_picture(picture: usize, face: Face) -> faces::Face {
    faces::Face {
        picture,
        vector: face.vector,
    }
}

fn stretches(seconds: impl Iterator<Item = u32>) -> Vec<Stretch> {
    let wide = u64::from(EVERY_S) * 1000;
    let around = seconds.map(|second| Span::around(u64::from(second) * 1000, wide));
    let spans = joined(around.collect(), APART_MS).into_iter();
    spans
        .map(|span| Stretch {
            start_ms: span.from_ms,
            end_ms: span.to_ms,
        })
        .collect()
}

fn portraits(ctx: &JobContext, cast: &[CastMember], reader: &Reader) -> Result<Vec<Vec<Vec<f32>>>> {
    let mut known = vec![Vec::new(); cast.len()];
    let kept = |member| jpeg_rendition(&ctx.state.config.data_dir, portrait_name(member)?);
    let files: Vec<(usize, PathBuf)> =
        cast.iter().enumerate().filter_map(|(actor, member)| Some((actor, kept(member)?))).collect();
    for batch in files.chunks(AT_ONCE) {
        ensure!(!ctx.cancelled(), "cancelled");
        let pictures: Vec<&PathBuf> = batch.iter().map(|(_, file)| file).collect();
        for ((actor, _), found) in batch.iter().zip(reader.faces.read(&pictures)?) {
            let largest = found.into_iter().max_by(|a, b| area(a).total_cmp(&area(b)));
            known[*actor].extend(largest.map(|face| face.vector));
        }
    }
    Ok(known)
}

/// The name of the portrait of `member` among the pictures kept on this server.
pub fn portrait_name(member: &CastMember) -> Option<&str> {
    member.profile_url.as_deref()?.strip_prefix(IMAGES)
}

fn area(face: &Face) -> f32 {
    face.width * face.height
}

#[cfg(test)]
mod tests;
