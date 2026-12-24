//! Which folders hold a season of the show in the folder above them.

const SEASON: [&str; 13] = [
    "seasons",
    "season",
    "saisons",
    "saison",
    "staffel",
    "temporada",
    "stagione",
    "seizoen",
    "сезон",
    "mùa",
    "シーズン",
    "시즌",
    "الموسم",
];

// The words that make a title of it: "Season of the Witch", "Temporada de caza".
const OF: [&str; 5] = ["of ", "de ", "des ", "du ", "di "];

const CHINESE_NUMBERS: &str = "零一二三四五六七八九十";

const SEPARATORS: [char; 4] = [' ', '.', '_', '-'];

/// "Season 01", "Saison 1", "Specials", "S01": a season folder, not a show.
pub fn is_season_folder(name: &str) -> bool {
    let name = name.trim().to_lowercase();
    name == "specials" || numbered(&name).is_some() || chinese(&name).is_some()
}

/// The season a folder names, 0 for the specials.
pub(super) fn folder_season(name: &str) -> Option<u32> {
    let name = name.trim().to_lowercase();
    if name == "specials" {
        return Some(0);
    }
    let Some(rest) = numbered(&name) else {
        return chinese(&name);
    };
    let digits: String = rest.chars().take_while(char::is_ascii_digit).collect();
    digits.parse().ok()
}

// "第2季", "第二季".
fn chinese(name: &str) -> Option<u32> {
    let number = name.strip_prefix('第')?.split_once('季')?.0.trim();
    number.parse().ok().or_else(|| {
        (0..)
            .zip(CHINESE_NUMBERS.chars())
            .find_map(|(value, letter)| (number.chars().eq([letter])).then_some(value))
    })
}

// What follows the word for a season, or the `s` of "S01".
fn numbered(name: &str) -> Option<&str> {
    let Some(after) = SEASON.iter().find_map(|word| name.strip_prefix(word)) else {
        return name.strip_prefix('s').filter(|rest| is_short_number(rest));
    };
    let rest = after.trim_start_matches(SEPARATORS);
    let longer_word = after.starts_with(char::is_alphabetic);
    let title = OF.iter().any(|of| rest.starts_with(of));
    (!longer_word && !title).then_some(rest)
}

fn is_short_number(rest: &str) -> bool {
    (1..=3).contains(&rest.len()) && rest.bytes().all(|c| c.is_ascii_digit())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_season_folder_names_its_season() {
        let names = [
            "Season 02",
            "Saison 1",
            "S3",
            "s012",
            "Specials",
            "Season 1 (2008)",
            "season.4",
            "Season_05",
            "SEASON-6",
            "  Season7  ",
        ];

        let seasons: Vec<_> = names.into_iter().filter_map(folder_season).collect();

        assert_eq!(seasons, [2, 1, 3, 12, 0, 1, 4, 5, 6, 7]);
    }

    #[test]
    fn a_season_is_read_in_the_languages_of_the_app() {
        for name in [
            "Staffel 2",
            "Temporada 2",
            "Stagione 2",
            "Seizoen 2",
            "Сезон 2",
            "Mùa 2",
            "シーズン2",
            "시즌 2",
            "الموسم 2",
        ] {
            assert!(is_season_folder(name), "{name}");
            assert_eq!(folder_season(name), Some(2), "{name}");
        }
    }

    #[test]
    fn a_season_is_read_in_chinese() {
        let names = ["第2季", "第 3 季", "第二季", "第十季", "第1季 (2008)"];

        let seasons: Vec<_> = names.into_iter().filter_map(folder_season).collect();

        assert_eq!(seasons, [2, 3, 2, 10, 1]);
        assert!(is_season_folder("第二季"));
        for name in ["第季", "第二部", "第百季", "四季", "季"] {
            assert!(!is_season_folder(name), "{name}");
        }
    }

    #[test]
    fn a_season_folder_may_carry_no_number() {
        for name in ["Season", "Seasons", "Season One", "Seasons 1-3"] {
            assert!(is_season_folder(name), "{name}");
        }
        assert_eq!(folder_season("Season"), None);
        assert_eq!(folder_season("Season One"), None);
    }

    #[test]
    fn a_title_that_opens_on_the_word_is_a_show() {
        for name in [
            "The Office",
            "Seasonal",
            "Season of the Witch",
            "Seasons of Love",
            "Saison des amours",
            "Temporada de caza",
            "S",
            "s2000",
            "S.W.A.T.",
            "Specials of the Day",
        ] {
            assert!(!is_season_folder(name), "{name}");
            assert_eq!(folder_season(name), None, "{name}");
        }
    }
}
