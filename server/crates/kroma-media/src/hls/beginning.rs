//! The first seconds of a film in one answer. A player far from the server asks
//! once and shows a picture as soon as the first part is in, where the playlist,
//! the init and the first segment would each be a journey there and back.

use super::cut::segments_of;
use super::naming::INIT;
use super::part::Part;
use super::prelude::piece_of;
use super::session::Sessions;

/// The beginning of a film, and what it goes on from.
pub struct Beginning {
    /// The playlist its parts are listed in.
    pub playlist: String,
    /// Where its clock starts on the film's, in seconds.
    pub start: f64,
    /// The init and the first parts, in order.
    pub files: Vec<File>,
}

/// One file the playlist names.
pub struct File {
    pub name: String,
    /// How much film it holds.
    pub seconds: f64,
    pub bytes: Vec<u8>,
}

impl Sessions {
    pub(super) async fn beginning(&self, key: &str, playlist: &str) -> Option<Vec<File>> {
        let (session, answer) = self.serving_session(key).await?;
        let begun = std::iter::once((0.0, INIT)).chain(pieces_of(playlist));
        let mut files = Vec::new();
        for (seconds, name) in begun {
            files.push(File {
                name: name.to_string(),
                seconds,
                bytes: session.bytes_of(name, answer.as_ref()).await?,
            });
        }
        let parts = parts_of(playlist);
        for parts in parts.chunk_by(|(_, one), (_, next)| one.segment == next.segment) {
            let (_, Part { segment, .. }) = parts.first()?;
            let whole = session
                .joined(*segment..=*segment, answer.as_ref())
                .await?;
            files.extend(parts.iter().map(|(seconds, part)| File {
                name: part.name(),
                seconds: *seconds,
                bytes: part.out_of(&whole),
            }));
        }
        Some(files)
    }
}

fn pieces_of(playlist: &str) -> impl Iterator<Item = (f64, &str)> {
    segments_of(playlist)
        .into_iter()
        .map(|listed| (listed.seconds, listed.name))
        .take_while(|(_, name)| piece_of(name).is_some())
}

fn parts_of(playlist: &str) -> Vec<(f64, Part)> {
    segments_of(playlist)
        .iter()
        .map_while(|listed| Some((listed.seconds, Part::of_name(listed.name)?)))
        .collect()
}

#[cfg(test)]
mod tests;
