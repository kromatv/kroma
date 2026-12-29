use std::path::PathBuf;

use super::{Art, BANNERS, Folder, Folders};

struct SeasonRole {
    in_own_folder: &'static [&'static str],
    after_number: &'static str,
    number_alone: bool,
}

const POSTER: SeasonRole = SeasonRole {
    in_own_folder: &["poster", "folder", "cover", "default"],
    after_number: "poster",
    number_alone: true,
};

const BANNER: SeasonRole = SeasonRole {
    in_own_folder: &BANNERS,
    after_number: "banner",
    number_alone: false,
};

/// One season of a show: its number and the videos of its episodes.
pub struct SeasonVideos<'a> {
    pub number: u32,
    pub videos: &'a [PathBuf],
}

/// The poster and the banner kept for one `season` of a show whose `episodes`
/// are given. In the season's own folder, a folder named as a season that holds
/// no other episode: `poster`, `folder`, `cover` or `default`, and `banner`, as
/// Jellyfin reads them, or the season's number, `Season01` and
/// `season01-banner`, as Plex does. Else, in the show's folder,
/// `season01-poster` and `season01-banner`, as Kodi does. Season 0 also takes
/// `season-specials-poster` and `season-specials-banner`.
pub fn season_art(folders: &Folders, episodes: &[PathBuf], season: &SeasonVideos<'_>) -> Art {
    let held = Held {
        own: folders.of_season(season.videos),
        show: folders.of_show(episodes),
        number: season.number,
    };
    Art {
        poster: held.file(&POSTER),
        banner: held.file(&BANNER),
        ..Art::default()
    }
}

struct Held<'a> {
    own: Vec<&'a Folder>,
    show: Vec<&'a Folder>,
    number: u32,
}

impl Held<'_> {
    fn file(&self, role: &SeasonRole) -> Option<PathBuf> {
        let numbered = numbered(self.number, role);
        let numbered: Vec<&str> = numbered.iter().map(String::as_str).collect();
        first_in(&self.own, role.in_own_folder)
            .or_else(|| first_in(&self.own, &numbered))
            .or_else(|| first_in(&self.show, &numbered))
    }
}

fn first_in(folders: &[&Folder], names: &[&str]) -> Option<PathBuf> {
    folders.iter().find_map(|folder| folder.first_of(names))
}

fn numbered(number: u32, role: &SeasonRole) -> Vec<String> {
    let suffix = role.after_number;
    let mut names = Vec::new();
    for season in [format!("season{number:02}"), format!("season{number}")] {
        names.push(format!("{season}-{suffix}"));
        if role.number_alone {
            names.push(season);
        }
    }
    if number == 0 {
        names.push(format!("season-specials-{suffix}"));
    }
    names
}
