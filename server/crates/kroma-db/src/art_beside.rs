//! The pictures a scan found beside each title's files, and the poster, the
//! backdrop, the logo and the banner they put in front of fetched art, behind
//! the ones an admin chose and before the ones found inside a video.

use std::collections::{HashMap, HashSet};

use rusqlite::params;

use kroma_domain::Metadata;

use crate::chunked::query_by_subject_ids;
use crate::scanned::{self, Rewrite, Table};
use crate::{Connection, Pool, Result};

/// The role of a picture kept as a title's poster.
pub const POSTER: &str = "poster";
/// The role of a picture kept as a title's backdrop.
pub const BACKDROP: &str = "backdrop";
/// The role of a picture kept as a title's logo.
pub const LOGO: &str = "logo";
/// The role of a picture kept as the banner of a show or of one of its seasons.
pub const BANNER: &str = "banner";
/// The role of a picture kept as an episode's still, which travels as its
/// backdrop.
pub const STILL: &str = "still";
/// The subject kind of a picture kept as a season's, under [`season_id`].
pub const SEASON: &str = "season";

/// The SQL that reads the URL kept for one picture of a title, the one an
/// admin chose before the one beside its files and the one inside a video, or
/// NULL:
/// `kept_url!("show", "i.show_id", "poster")`.
macro_rules! kept_url {
    ($kind:literal, $id:literal, $role:literal) => {
        concat!(
            "(SELECT k.url FROM art_kept k WHERE k.subject_kind = '",
            $kind,
            "' AND k.subject_id = ",
            $id,
            " AND k.role = '",
            $role,
            "' ORDER BY k.precedence DESC LIMIT 1)"
        )
    };
}
pub(crate) use kept_url;

const PICTURES: Table = Table {
    name: "art_beside",
    columns: &[
        "subject_kind",
        "subject_id",
        "role",
        "library",
        "picture",
        "url",
    ],
    key: 3,
};

/// One picture a scan found beside a title's files: whose it is, what it is to
/// that title, where it is on disk, and the URL it is served under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Picture {
    pub subject_kind: &'static str,
    pub subject_id: String,
    pub library: String,
    pub role: &'static str,
    pub path: String,
    pub url: String,
}

/// The id a season's picture is kept under: its show's id and its number.
pub fn season_id(show: &str, number: u32) -> String {
    format!("{show}:{number}")
}

/// The show and the number a [`season_id`] names, or None for any other id.
pub fn season_of(id: &str) -> Option<(&str, u32)> {
    let (show, number) = id.rsplit_once(':')?;
    Some((show, number.parse().ok()?))
}

/// Where on disk the picture served under a URL is, and its role. A picture
/// found inside a video (see [`crate::art_embedded`]) names its stream there.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Source {
    pub path: String,
    pub role: String,
    pub stream: Option<u32>,
}

/// Replace what earlier scans found with `pictures`. The libraries of `kept`,
/// whose folders a scan could not all read, keep what they held as well.
/// Returns how many pictures were written: only the ones that changed.
pub fn replace(pool: &Pool, pictures: &[Picture], kept: &HashSet<String>) -> Result<usize> {
    let rows = pictures.iter().map(|p| {
        (
            p.subject_kind,
            &p.subject_id,
            p.role,
            &p.library,
            &p.path,
            &p.url,
        )
    });
    let table = Rewrite {
        table: &PICTURES,
        kept,
    };
    scanned::rewrite(pool, table, rows)
}

/// The picture served under `url`, when a scan found one beside a title's
/// files or a probe found one inside a video.
pub fn source_of(pool: &Pool, url: &str) -> Result<Option<Source>> {
    pool.query_optional(
        "SELECT picture, role, NULL FROM art_beside WHERE url = ?1 \
         UNION ALL \
         SELECT f.abs_path, e.role, e.stream FROM art_embedded e \
         JOIN files f ON f.id = e.file_id WHERE e.url = ?1 \
         LIMIT 1",
        [url],
        |r| {
            Ok(Source {
                path: r.get(0)?,
                role: r.get(1)?,
                stream: r.get(2)?,
            })
        },
    )
}

/// Pass over the picture served under `url` until the next scan finds it
/// again: it could not be read. Returns how many rows went.
pub fn forget(pool: &Pool, url: &str) -> Result<usize> {
    pool.execute("DELETE FROM art_beside WHERE url = ?1", [url])
}

/// The URL of the poster kept for the `kind` title `id`: the one an admin
/// chose, else the one beside its files, else the one inside a video.
pub fn poster_of(pool: &Pool, kind: &str, id: &str) -> Result<Option<String>> {
    kept_as(pool, POSTER, (kind, id))
}

/// The URL of the banner kept for the `kind` title `id`: the one an admin
/// chose, else the one beside its files.
pub fn banner_of(pool: &Pool, kind: &str, id: &str) -> Result<Option<String>> {
    kept_as(pool, BANNER, (kind, id))
}

fn kept_as(pool: &Pool, role: &str, (kind, id): (&str, &str)) -> Result<Option<String>> {
    pool.optional_value(
        "SELECT url FROM art_kept \
         WHERE subject_kind = ?1 AND subject_id = ?2 AND role = ?3 \
         ORDER BY precedence DESC LIMIT 1",
        params![kind, id, role],
    )
}

/// The poster, the backdrop, the logo and the banner of one title.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Urls {
    pub poster: Option<String>,
    pub backdrop: Option<String>,
    pub logo: Option<String>,
    pub banner: Option<String>,
}

impl Urls {
    pub(crate) fn set(&mut self, role: &str, url: String) {
        match role {
            POSTER => self.poster = Some(url),
            BACKDROP | STILL => self.backdrop = Some(url),
            LOGO => self.logo = Some(url),
            BANNER => self.banner = Some(url),
            _ => {}
        }
    }
}

pub(crate) fn wear<T: Clone>(worn: &mut Option<T>, kept: &Option<T>) {
    if kept.is_some() {
        worn.clone_from(kept);
    }
}

#[derive(Default)]
pub(crate) struct Art(HashMap<String, Urls>);

impl Art {
    pub(crate) fn load(conn: &Connection, kind: &str, ids: &[&str]) -> Result<Self> {
        query_by_subject_ids(
            conn,
            kind,
            ids,
            &[],
            |ph| {
                format!(
                    "SELECT subject_id, role, url FROM art_kept \
                     WHERE subject_kind = ? AND subject_id IN ({ph}) ORDER BY precedence"
                )
            },
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )
        .map(Self::of)
    }

    fn of(kept: Vec<(String, String, String)>) -> Self {
        let mut art = Self::default();
        for (id, role, url) in kept {
            art.0.entry(id).or_default().set(&role, url);
        }
        art
    }

    pub(crate) fn paint(&self, id: &str, meta: Option<&mut Metadata>) {
        let (Some(urls), Some(meta)) = (self.0.get(id), meta) else {
            return;
        };
        wear(&mut meta.poster_url, &urls.poster);
        wear(&mut meta.backdrop_url, &urls.backdrop);
        wear(&mut meta.logo_url, &urls.logo);
    }

    pub(crate) fn paint_still(&self, id: &str, meta: &mut Option<Metadata>) {
        let still = self.0.get(id).and_then(|urls| urls.backdrop.as_ref());
        if let Some(still) = still {
            meta.get_or_insert_with(Metadata::blank).backdrop_url = Some(still.clone());
        }
    }

    pub(crate) fn urls(&self, id: &str) -> Option<&Urls> {
        self.0.get(id)
    }

    pub(crate) fn poster(&self, id: &str) -> Option<String> {
        self.0.get(id).and_then(|urls| urls.poster.clone())
    }

    pub(crate) fn banner(&self, id: &str) -> Option<String> {
        self.0.get(id).and_then(|urls| urls.banner.clone())
    }

    pub(crate) fn paint_poster(&self, id: &str, meta: Option<&mut Metadata>) {
        let poster = self.0.get(id).and_then(|urls| urls.poster.as_ref());
        if let (Some(poster), Some(meta)) = (poster, meta) {
            meta.poster_url = Some(poster.clone());
        }
    }
}

#[cfg(test)]
mod tests;
