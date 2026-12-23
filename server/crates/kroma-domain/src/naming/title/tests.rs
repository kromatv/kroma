use super::*;

fn read(name: &str) -> (String, Option<u32>) {
    title_and_year(name)
}

fn titled(title: &str, year: u32) -> (String, Option<u32>) {
    (title.to_string(), Some(year))
}

#[test]
fn a_release_name_gives_its_title_and_its_year() {
    for (name, title, year) in [
        ("The.Matrix.1999.1080p.BluRay.x264-GRP", "The Matrix", 1999),
        ("The_Matrix_1999", "The Matrix", 1999),
        ("The Matrix [1999] {4K}", "The Matrix", 1999),
        ("Movie 1080p BluRay 2010", "Movie", 2010),
        ("Amélie 2001 1080p", "Amélie", 2001),
        ("Movie - 2004 - FRENCH", "Movie", 2004),
    ] {
        assert_eq!(read(name), titled(title, year), "{name}");
    }
}

#[test]
fn a_year_in_parentheses_wins_over_the_others() {
    for (name, title, year) in [
        ("Blade Runner 2049 (2017) 2160p", "Blade Runner 2049", 2017),
        ("Uncut Gems (2019) WEBDL-1080p", "Uncut Gems", 2019),
        ("The French Dispatch (2021)", "The French Dispatch", 2021),
        ("1917 (2019)", "1917", 2019),
        ("(2010) Inception 1080p", "Inception", 2010),
        ("(2010) 12 Monkeys", "12 Monkeys", 2010),
    ] {
        assert_eq!(read(name), titled(title, year), "{name}");
    }
}

#[test]
fn the_last_year_is_the_one_of_the_release() {
    for (name, title, year) in [
        ("1917.2019.1080p.BluRay", "1917", 2019),
        ("2012.2009.1080p", "2012", 2009),
        ("Blade.Runner.2049.2017.2160p", "Blade Runner 2049", 2017),
        ("Wonder.Woman.1984.2020.1080p", "Wonder Woman 1984", 2020),
        (
            "2001.A.Space.Odyssey.1968.x265",
            "2001 A Space Odyssey",
            1968,
        ),
        ("Death Race 2000 1975", "Death Race 2000", 1975),
    ] {
        assert_eq!(read(name), titled(title, year), "{name}");
    }
}

#[test]
fn a_leading_year_hands_the_title_back_to_the_text_behind_it() {
    assert_eq!(
        read("2018 - LaserGame - Indian Forest"),
        titled("LaserGame - Indian Forest", 2018)
    );
    assert_eq!(read("2018.Holidays.1080p"), titled("Holidays", 2018));
}

#[test]
fn a_name_that_is_one_number_is_a_title() {
    for (name, title) in [
        ("1923", "1923"),
        ("(2010)", "2010"),
        ("(2010) 1080p", "2010"),
        ("2012.1080p.BluRay", "2012"),
        ("Blade Runner 2049", "Blade Runner 2049"),
        ("Cyberpunk 2077", "Cyberpunk 2077"),
        ("Just A Clean Title", "Just A Clean Title"),
        ("12 émissions", "12 émissions"),
    ] {
        assert_eq!(read(name), (title.to_string(), None), "{name}");
    }
}

#[test]
fn a_title_may_be_a_release_word() {
    for (name, title, year) in [
        ("Opus.2025.1080p.WEB-DL", "Opus", Some(2025)),
        ("French 1080p", "French", None),
        ("[4K] Movie x265", "4K Movie", None),
        ("1080p.BluRay", "1080p", None),
        ("Remux", "Remux", None),
        ("- Remux 1080p", "Remux", None),
        ("2160p.UHD.Movie", "2160p", None),
        ("", "", None),
    ] {
        assert_eq!(read(name), (title.to_string(), year), "{name}");
    }
}

#[test]
fn a_title_and_a_year_can_be_read_apart() {
    assert_eq!(clean_title("The Matrix (1999)"), "The Matrix");
    assert_eq!(parse_year("The Matrix (1999)"), Some(1999));
    assert_eq!(parse_year("No Year Here"), None);
}

#[test]
fn an_episode_title_keeps_its_numbers_and_loses_the_release_words() {
    assert_eq!(clean_episode_title("The Dundies 1080p x265"), "The Dundies");
    assert_eq!(clean_episode_title(" - Episode 50 - "), "Episode 50");
    assert_eq!(clean_episode_title("The Year 1999"), "The Year 1999");
    assert_eq!(clean_episode_title("1080p BluRay"), "");
    assert_eq!(clean_episode_title(""), "");
}
