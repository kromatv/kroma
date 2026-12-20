//! Whether a release is of the title a search asked for, and the spelling a
//! release name and a title are compared in.

use kroma_scene::{ParsedRelease, Reject};
use serde_json::json;

use crate::points::indexer::{Query, Release};

const LINKING_WORDS: [&str; 14] = [
    "a", "an", "and", "d", "de", "des", "du", "et", "l", "la", "le", "les", "of", "the",
];
const COUNTRIES: [&str; 5] = ["au", "ca", "nz", "uk", "us"];
const FOLDS: [(&str, char); 8] = [
    ("àáâãäå", 'a'),
    ("ç", 'c'),
    ("èéêë", 'e'),
    ("ìíîï", 'i'),
    ("ñ", 'n'),
    ("òóôõö", 'o'),
    ("ùúûü", 'u'),
    ("ýÿ", 'y'),
];

fn name_words(name: &str) -> Vec<String> {
    name.to_lowercase()
        .replace('&', " and ")
        .chars()
        .map(fold)
        .collect::<String>()
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|word| !word.is_empty())
        .map(str::to_string)
        .collect()
}

/// A name as releases spell it, reduced to what survives every spelling:
/// lowercase letters and digits, accents dropped, `&` read as `and`.
pub(crate) fn clean_title(name: &str) -> String {
    name_words(name).concat()
}

/// Refuses a release of another title than the one searched. An id the
/// indexer sent with it settles the question. Without one, a name holding
/// every word of the searched name and more is another title, unless the
/// searched name ends it, as after a site's prefix or a franchise. A name
/// sharing less proves nothing: an indexer that searched by id finds the
/// title under its names in other languages.
pub fn same_title(release: &Release, parsed: &ParsedRelease, query: &Query) -> Result<(), Reject> {
    let Some((searched, tmdb_id)) = searched(query) else {
        return Ok(());
    };
    let same = match ids_agree(release, query, tmdb_id) {
        Some(agree) => agree,
        None => !longer_name(&parsed.title, searched),
    };
    same.then_some(())
        .ok_or_else(|| other_title(&parsed.title, searched))
}

fn fold(c: char) -> char {
    FOLDS
        .iter()
        .find(|(accented, _)| accented.contains(c))
        .map_or(c, |&(_, plain)| plain)
}

fn key_words(name: &str) -> Vec<String> {
    name_words(name)
        .into_iter()
        .filter(|word| !LINKING_WORDS.contains(&word.as_str()))
        .collect()
}

fn searched(query: &Query) -> Option<(&str, Option<u64>)> {
    match query {
        Query::Movie { title, tmdb_id, .. }
        | Query::Episode { title, tmdb_id, .. }
        | Query::Season { title, tmdb_id, .. } => Some((title, *tmdb_id)),
        Query::Text { .. } => None,
    }
}

fn ids_agree(release: &Release, query: &Query, tmdb_id: Option<u64>) -> Option<bool> {
    let tmdb = release
        .tmdb_id
        .filter(|id| *id > 0)
        .zip(tmdb_id)
        .map(|(found, wanted)| found == wanted);
    tmdb.or_else(|| imdb_agrees(release, query))
}

fn imdb_agrees(release: &Release, query: &Query) -> Option<bool> {
    let Query::Movie {
        imdb_id: Some(wanted),
        ..
    } = query
    else {
        return None;
    };
    let found = imdb_number(release.imdb_id.as_deref()?)?;
    Some(imdb_number(wanted) == Some(found))
}

fn imdb_number(id: &str) -> Option<u64> {
    id.trim()
        .trim_start_matches("tt")
        .parse()
        .ok()
        .filter(|number| *number > 0)
}

fn longer_name(found: &str, searched: &str) -> bool {
    let wanted = key_words(searched);
    let found = key_words(found);
    let holds_every_word = wanted.iter().all(|word| found.contains(word));
    !wanted.is_empty() && holds_every_word && !ends_with(&found, &wanted)
}

fn ends_with(found: &[String], wanted: &[String]) -> bool {
    let before_country = match found.split_last() {
        Some((last, rest)) if COUNTRIES.contains(&last.as_str()) => rest,
        _ => found,
    };
    found.ends_with(wanted) || before_country.ends_with(wanted)
}

fn other_title(found: &str, wanted: &str) -> Reject {
    Reject {
        rule: "wrong-title".into(),
        note: format!("{found} vs {wanted}"),
        params: [("title", found), ("wantedTitle", wanted)]
            .into_iter()
            .map(|(key, value)| (key.to_string(), json!(value)))
            .collect(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::search::test_support::release;

    fn episode(title: &str) -> Query {
        Query::Episode {
            tmdb_id: Some(42),
            title: title.into(),
            season: 1,
            episode: 10,
        }
    }

    fn movie(title: &str, imdb_id: Option<&str>) -> Query {
        Query::Movie {
            tmdb_id: Some(603),
            imdb_id: imdb_id.map(str::to_string),
            title: title.into(),
            year: Some(1999),
        }
    }

    fn judged(name: &str, query: &Query) -> Result<(), Reject> {
        let release = release(name, Some(9));
        same_title(&release, &kroma_scene::parse_release_name(name), query)
    }

    fn sent_ids(name: &str, tmdb_id: Option<u64>, imdb_id: Option<&str>) -> Release {
        Release {
            tmdb_id,
            imdb_id: imdb_id.map(str::to_string),
            ..release(name, Some(9))
        }
    }

    #[test]
    fn a_longer_title_holding_every_searched_word_is_another_title() {
        let name = "The.Banished.Court.Magician.Aims.To.Become.The.Strongest.S01E10.1080p.WEB.H264-SKYANiME";

        let refused = judged(name, &episode("The Court")).unwrap_err();

        assert_eq!(refused.rule, "wrong-title");
        assert_eq!(refused.params["wantedTitle"], "The Court");
        assert_eq!(
            refused.params["title"],
            "The Banished Court Magician Aims To Become The Strongest"
        );
    }

    #[test]
    fn a_title_that_starts_with_the_searched_name_and_goes_on_is_another_title() {
        let show = episode("The Court");
        let film = movie("The Matrix", None);

        assert!(judged("Court.of.Gold.S01E10.1080p.WEB.H264-GRP", &show).is_err());
        assert!(judged("The.Matrix.Reloaded.2003.1080p.BluRay.x264", &film).is_err());
    }

    #[test]
    fn the_searched_name_with_or_without_its_article_or_year_is_the_title() {
        let query = episode("The Court");

        assert!(judged("The.Court.2026.S01E10.1080p.WEB.H264-GRP", &query).is_ok());
        assert!(judged("Court.S01E10.720p.HDTV.x264-GRP", &query).is_ok());
        assert!(judged("The Court (2026) S01 EP (57-60) WEB-DL - 1080p", &query).is_ok());
    }

    #[test]
    fn a_site_prefix_or_a_franchise_before_the_searched_name_is_the_title() {
        let prefixed = episode("The Court");
        let franchise = episode("Andor");

        assert!(judged("www.Torrenting.com - The.Court.S01E10.1080p", &prefixed).is_ok());
        assert!(judged("Star.Wars.Andor.S01E10.2160p.WEB.H265-GRP", &franchise).is_ok());
    }

    #[test]
    fn a_country_after_the_searched_name_is_the_title() {
        let query = episode("The Office");

        assert!(judged("The.Office.US.S01E10.720p.WEB.x264-GRP", &query).is_ok());
    }

    #[test]
    fn a_name_that_shares_too_little_with_the_searched_one_proves_nothing() {
        let query = episode("L'Attaque des Titans");

        assert!(judged("Attack.on.Titan.S01E10.1080p.WEB.H264-GRP", &query).is_ok());
        assert!(judged("S01E10.1080p.WEB.H264-GRP", &query).is_ok());
    }

    #[test]
    fn the_tmdb_id_an_indexer_sends_settles_it_whatever_the_name() {
        let name = "Shingeki.no.Kyojin.S01E10.1080p";
        let parsed = kroma_scene::parse_release_name(name);
        let query = episode("Attack on Titan");

        assert!(same_title(&sent_ids(name, Some(42), None), &parsed, &query).is_ok());
        assert!(same_title(&sent_ids(name, Some(7), None), &parsed, &query).is_err());
        assert!(same_title(&sent_ids(name, Some(0), None), &parsed, &query).is_ok());
    }

    #[test]
    fn an_imdb_id_settles_a_film_however_the_indexer_writes_it() {
        let name = "The.Matrix.Reloaded.2003.1080p.BluRay.x264";
        let parsed = kroma_scene::parse_release_name(name);
        let query = movie("The Matrix", Some("tt0133093"));

        assert!(same_title(&sent_ids(name, None, Some("0133093")), &parsed, &query).is_ok());
        assert!(same_title(&sent_ids(name, None, Some("tt0234215")), &parsed, &query).is_err());
        assert!(judged(name, &query).is_err());
    }

    #[test]
    fn a_free_text_search_is_for_no_title() {
        let query = Query::Text {
            query: "court".into(),
        };

        assert!(judged("The.Banished.Court.S01E10.1080p", &query).is_ok());
    }

    #[test]
    fn a_name_is_cleaned_down_to_what_every_spelling_shares() {
        assert_eq!(clean_title("Amélie & Co."), "amelieandco");
        assert_eq!(clean_title("Money.Heist"), "moneyheist");
    }

    #[test]
    fn every_accented_letter_folds_to_its_plain_one() {
        assert_eq!(
            clean_title("àâä çéèêë îï ñ ôö ùûü ýÿ"),
            "aaaceeeeiinoouuuyy"
        );
    }
}
