//! Which name identifies the *series* an episode belongs to.
//!
//! A season folder is proof that the directory above it is a show folder, so
//! when the path has one the folder wins and every release naming convention
//! inside it collapses to a single show. Without a season folder the path says
//! nothing (a flat dump holds many shows side by side), so the filename is
//! read first and the containing directory is only the fallback for a file
//! that carries no name of its own.

use std::path::Path;

use super::Located;
use super::season_folder::is_season_folder;
use super::title::{clean_title, parse_year, title_and_year};

/// The show a file belongs to: its title and, when the path or the name carries
/// one, its year.
pub(super) struct ShowIdentity {
    pub(super) title: String,
    pub(super) year: Option<u32>,
}

/// Resolve the show from the directories between the library root and the file,
/// the filename text preceding the season/episode marker, and the whole stem as
/// a last resort.
pub(super) fn identify(file: &Located, before: &str) -> ShowIdentity {
    let Located { root, stem, dirs } = file;
    let own = title_and_year(before);
    let nameless = own.0.is_empty();
    let folder = show_folder(dirs)
        .or_else(|| nameless.then(|| nearest_named_dir(dirs).unwrap_or_else(|| root_name(root))));
    let (title, year) = folder.map_or(own, title_and_year);
    ShowIdentity {
        title: Some(title)
            .filter(|title| !title.is_empty())
            .unwrap_or_else(|| clean_title(stem)),
        year: year.or_else(|| nearest_named_dir(dirs).and_then(parse_year)),
    }
}

// The directory a season folder vouches for: the nearest ancestor above the
// trailing run of season folders. `None` when the path has no season folder at
// all, or when that run reaches the library root.
fn show_folder(dirs: &[String]) -> Option<&str> {
    let named = dirs.iter().rposition(|dir| !is_season_folder(dir))?;
    (named + 1 < dirs.len()).then(|| dirs[named].as_str())
}

fn nearest_named_dir(dirs: &[String]) -> Option<&str> {
    dirs.iter()
        .rfind(|d| !is_season_folder(d))
        .map(String::as_str)
}

fn root_name(root: &Path) -> &str {
    root.file_name()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn named(root: &str, dirs: &[&str], (before, stem): (&str, &str)) -> ShowIdentity {
        let file = Located {
            root: Path::new(root),
            stem,
            dirs: dirs.iter().map(ToString::to_string).collect(),
        };
        identify(&file, before)
    }

    #[test]
    fn a_season_folder_hands_the_show_to_the_directory_above_it() {
        let d = ["Shows", "Breaking Bad", "Season 01"];

        let show = named("/lib", &d, ("", "S01E01"));

        assert_eq!(show.title, "Breaking Bad");
    }

    #[test]
    fn the_directory_above_the_season_folder_wins_over_the_filename() {
        let d = ["The Office (US)", "Season 01"];

        let show = named("/lib", &d, ("Office.US.", "Office.US.S01E01"));

        assert_eq!(show.title, "The Office US");
        assert_eq!(show.year, None);
    }

    #[test]
    fn a_run_of_season_folders_is_skipped_whole() {
        let d = ["Breaking Bad", "Season 01", "Specials"];

        let show = named("/lib", &d, ("", "S00E01"));

        assert_eq!(show.title, "Breaking Bad");
    }

    #[test]
    fn a_flat_folder_lets_each_filename_name_its_own_show() {
        let d = ["all"];
        let root = "/lib";

        let one = named(root, &d, ("Breaking.Bad.", "Breaking.Bad.S01E01.1080p"));
        let two = named(root, &d, ("The.Office.", "The.Office.S01E01.1080p"));

        assert_eq!(one.title, "Breaking Bad");
        assert_eq!(two.title, "The Office");
    }

    #[test]
    fn a_nameless_file_takes_the_folder_holding_it() {
        let d = ["Breaking Bad (2008)"];

        let show = named("/lib", &d, ("", "S01E01"));

        assert_eq!(show.title, "Breaking Bad");
        assert_eq!(show.year, Some(2008));
    }

    #[test]
    fn a_nameless_file_at_the_library_root_takes_the_root_folder() {
        let root = "/media/4k Shows";

        let one = named(root, &[], ("", "S01E01"));
        let two = named(root, &[], ("", "S01E02"));

        assert_eq!(one.title, "4k Shows");
        assert_eq!(one.title, two.title);
    }

    #[test]
    fn a_year_missing_from_the_filename_is_widened_from_the_show_folder() {
        let d = ["The Office (2005)"];

        let show = named("/lib", &d, ("The Office - ", "The Office - S01E01"));

        assert_eq!(show.title, "The Office");
        assert_eq!(show.year, Some(2005));
    }

    #[test]
    fn a_bucket_folder_never_lends_its_year_to_a_show_it_does_not_name() {
        let d = ["all"];

        let show = named("/lib", &d, ("Breaking.Bad.", "Breaking.Bad.S01E01"));

        assert_eq!(show.year, None);
    }

    #[test]
    fn a_folder_that_is_only_a_year_names_the_show() {
        let d = ["(2010)", "Season 01"];

        let show = named("/lib", &d, ("", "S01E01"));

        assert_eq!(show.title, "2010");
    }

    #[test]
    fn a_season_folder_at_the_library_root_leaves_the_file_to_name_the_show() {
        let d = ["Season 01"];
        let root = "/lib/Shows";

        let by_file = named(root, &d, ("Breaking.Bad.", "Breaking.Bad.S01E01"));
        let nameless = named(root, &d, ("", "S01E01"));

        assert_eq!(by_file.title, "Breaking Bad");
        assert_eq!(nameless.title, "Shows");
    }

    #[test]
    fn a_stem_that_is_only_a_marker_survives_an_unnamed_root() {
        let show = named("/", &[], ("", "S01E01"));

        assert_eq!(show.title, "S01E01");
    }
}
