mod episodes;

use super::*;

fn p(root: &str, path: &str) -> Parsed {
    parse(Path::new(root), Path::new(path))
}

#[test]
fn a_movie_with_no_year_anywhere_keeps_the_filename_title() {
    assert_eq!(
        p("/m", "/m/Movies/Inception.mkv"),
        Parsed::Movie {
            title: "Inception".into(),
            year: None
        }
    );
}

#[test]
fn a_film_named_by_nothing_but_its_year_is_called_that() {
    for path in ["/m/(2010).mkv", "/m/2010/(2010) 1080p.mkv"] {
        let film = Parsed::Movie {
            title: "2010".into(),
            year: None,
        };

        assert_eq!(p("/m", path), film, "{path}");
    }
}

#[test]
fn a_folder_that_is_a_year_does_not_name_the_film() {
    assert_eq!(
        p("/m", "/m/2018/Inception.mkv"),
        Parsed::Movie {
            title: "Inception".into(),
            year: None
        }
    );
}

#[test]
fn a_shelf_of_one_year_does_not_name_its_films() {
    for shelf in ["Movies 2010", "Films (2010)", "Películas 2010", "电影 2010"] {
        let film = Parsed::Movie {
            title: "Inception".into(),
            year: None,
        };

        assert_eq!(
            p("/m", &format!("/m/{shelf}/Inception.mkv")),
            film,
            "{shelf}"
        );
    }
}

#[test]
fn movie_in_year_folder() {
    assert_eq!(
        p(
            "/m",
            "/m/Blade Runner 2049 (2017)/Blade Runner 2049 (2017) 2160p BluRay x265.mkv"
        ),
        Parsed::Movie {
            title: "Blade Runner 2049".into(),
            year: Some(2017)
        }
    );
}

#[test]
fn movie_flat_dotted() {
    assert_eq!(
        p("/m", "/m/The.Matrix.1999.1080p.BluRay.x264-GROUP.mp4"),
        Parsed::Movie {
            title: "The Matrix".into(),
            year: Some(1999)
        }
    );
}

#[test]
fn movie_title_from_folder_when_file_is_generic() {
    assert_eq!(
        p("/m", "/m/Inception (2010)/movie.mkv"),
        Parsed::Movie {
            title: "Inception".into(),
            year: Some(2010)
        }
    );
}

#[test]
fn dictionary_words_survive_in_titles() {
    // "french"/"uncut" are release tags AND real words; the authoritative
    // `(YYYY)` boundary must win so the title is not clipped at them.
    assert_eq!(
        clean_title("The French Dispatch (2021) [EN+FR] Bluray-1080p"),
        "The French Dispatch"
    );
    assert_eq!(clean_title("Uncut Gems (2019) WEBDL-1080p"), "Uncut Gems");
    // Bare-year layout, still must keep the dictionary word.
    assert_eq!(
        clean_title("The French Connection 1971 1080p BluRay"),
        "The French Connection"
    );
}

#[test]
fn french_dub_tag_stripped_when_adjacent_to_junk() {
    // No year: FRENCH sits right before a hard marker → both drop.
    assert_eq!(
        clean_title("Le Fabuleux Destin FRENCH DVDRip XviD"),
        "Le Fabuleux Destin"
    );
}

#[test]
fn leading_year_recovers_title() {
    // A year at the start must not wipe the whole title to "".
    assert_eq!(
        clean_title("2018 - LaserGame - Indian Forest"),
        "LaserGame - Indian Forest"
    );
}

#[test]
fn the_french_dispatch_parses_with_year() {
    assert_eq!(
        p(
            "/m",
            "/m/The French Dispatch (2021)/The French Dispatch (2021) [EN+FR] Bluray-1080p.mkv"
        ),
        Parsed::Movie {
            title: "The French Dispatch".into(),
            year: Some(2021)
        }
    );
}
