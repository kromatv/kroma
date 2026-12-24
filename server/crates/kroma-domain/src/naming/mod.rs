//! Plex-style filename / folder parsing.
//!
//! Decides whether a file is a movie or a TV episode, and pulls out the show
//! name, season, episode (incl. multi-episode files), titles and year using
//! the same cues Plex/Jellyfin rely on:
//!   * `S01E02`, `s1e2`, `S01E02-E03`, `1x02` season/episode markers
//!   * the folder a season folder vouches for as the *show* identity, and the
//!     filename when the path has no season folder to vouch for one (see
//!     [`show`])
//!   * `Movie Title (2017)` movie folders / filenames
//!   * release-junk stripping for clean titles (resolution, source, codec, group)
//!
//! This is pure domain logic: filename → parsed identity, no I/O.

mod marker;
mod season_folder;
mod show;
mod title;

use std::path::Path;

use marker::{Marker, find_loose_marker, find_marker};
use season_folder::folder_season;
pub use season_folder::is_season_folder;
use title::{clean_episode_title, title_and_year};
pub use title::{clean_title, parse_year};

/// Outcome of parsing one media file path.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Parsed {
    Movie {
        title: String,
        year: Option<u32>,
    },
    Episode {
        show_title: String,
        show_year: Option<u32>,
        season: u32,
        episode: u32,
        episode_end: Option<u32>,
        episode_title: Option<String>,
    },
}

/// Parse a media file located at `path`, relative to its library `root`.
pub fn parse(root: &Path, path: &Path) -> Parsed {
    let file = Located::new(root, path);
    match find_marker(file.stem) {
        Some(marker) => file.episode(&marker),
        None => file.movie(),
    }
}

/// Parse a file of a library declared as shows, which holds no movie. Past the
/// markers [`parse`] reads, `S211E06`, an absolute `Episode 259` or `Ep. 259`
/// and a leading `215 - ` number name the episode, and a marker that names no
/// season takes the nearest season folder's, else season 1. `None` when the
/// name carries no episode number at all.
pub fn parse_episode(root: &Path, path: &Path) -> Option<Parsed> {
    let file = Located::new(root, path);
    let season = file
        .dirs
        .iter()
        .rev()
        .map(String::as_str)
        .find_map(folder_season)
        .unwrap_or(1);
    let marker = find_marker(file.stem).or_else(|| find_loose_marker(file.stem, season))?;
    Some(file.episode(&marker))
}

const SHELVES: [&str; 8] = [
    "movies",
    "films",
    "filme",
    "filmes",
    "filmy",
    "películas",
    "фильмы",
    "电影",
];

fn is_shelf(title: &str) -> bool {
    SHELVES.contains(&title.to_lowercase().as_str())
}

struct Located<'a> {
    root: &'a Path,
    stem: &'a str,
    dirs: Vec<String>,
}

impl<'a> Located<'a> {
    fn new(root: &'a Path, path: &'a Path) -> Self {
        let stem = path
            .file_stem()
            .and_then(std::ffi::OsStr::to_str)
            .unwrap_or("Untitled");
        let dirs = path
            .parent()
            .and_then(|p| p.strip_prefix(root).ok())
            .map(|rel| {
                rel.components()
                    .filter_map(|c| c.as_os_str().to_str())
                    .map(ToString::to_string)
                    .collect()
            })
            .unwrap_or_default();
        Self { root, stem, dirs }
    }

    fn episode(&self, m: &Marker) -> Parsed {
        let show = show::identify(self, &self.stem[..m.start]);
        let after = self.stem.get(m.end..).unwrap_or("");
        let episode_title = Some(clean_episode_title(after)).filter(|t| !t.is_empty());
        Parsed::Episode {
            show_title: show.title,
            show_year: show.year,
            season: m.season,
            episode: m.episode,
            episode_end: m.episode_end,
            episode_title,
        }
    }

    // The folder names the film when it carries the year and the file does not:
    // "Inception (2010)/movie.mkv", but not "Movies 2010/Inception.mkv".
    fn movie(&self) -> Parsed {
        let own = title_and_year(self.stem);
        let folder = self.dirs.last().map(|dir| title_and_year(dir));
        let (title, year) = folder
            .filter(|(title, year)| own.1.is_none() && year.is_some() && !is_shelf(title))
            .unwrap_or(own);
        Parsed::Movie { title, year }
    }
}

#[cfg(test)]
mod tests;
