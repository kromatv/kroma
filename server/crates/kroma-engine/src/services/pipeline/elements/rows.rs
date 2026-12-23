use std::collections::{HashMap, HashSet};

use super::ledgers::{is_done, Ledgers};
use super::status::overall_of;
use super::title::element_title;
use super::treatments::{of_episode, of_film, of_show};
use crate::db::pipeline::{RawItem, RawShow};
use crate::model::{ElementRow, EpStats};

type Posters<'a> = HashMap<&'a str, &'a str>;

pub(super) fn element_rows(
    items: &[RawItem],
    shows: &[RawShow],
    ledgers: &Ledgers,
) -> Vec<ElementRow> {
    let posters: Posters<'_> = shows
        .iter()
        .filter_map(|show| Some((show.id.as_str(), show.poster.as_deref()?)))
        .collect();
    let episodes = episodes_by_show(items);
    let of_items = items.iter().map(|item| item_row(item, ledgers, &posters));
    let of_shows = shows.iter().map(|show| {
        let episodes = episodes
            .get(show.id.as_str())
            .map_or(&[][..], Vec::as_slice);
        show_row(show, episodes, ledgers)
    });
    of_items.chain(of_shows).collect()
}

fn episodes_by_show(items: &[RawItem]) -> HashMap<&str, Vec<&RawItem>> {
    let mut by_show: HashMap<&str, Vec<&RawItem>> = HashMap::new();
    for item in items.iter().filter(|item| item.kind == "episode") {
        if let Some(show) = item.show_id.as_deref() {
            by_show.entry(show).or_default().push(item);
        }
    }
    by_show
}

fn item_row(item: &RawItem, ledgers: &Ledgers, posters: &Posters<'_>) -> ElementRow {
    let (kind, poster, treatments) = match item.kind.as_str() {
        "episode" => (
            "episode",
            show_poster(item, posters),
            of_episode(item, ledgers),
        ),
        _ => ("film", item.poster.clone(), of_film(item, ledgers)),
    };
    ElementRow {
        id: item.id.clone(),
        kind: kind.to_string(),
        title: element_title(item),
        poster,
        year: item.year.map(|year| year as u32),
        genre: item.genre.clone(),
        duration_ms: item.duration_ms.map(|ms| ms as u64),
        season_count: None,
        overall: overall_of(&treatments).to_string(),
        treatments,
        ep_stats: None,
    }
}

fn show_poster(episode: &RawItem, posters: &Posters<'_>) -> Option<String> {
    let show = episode.show_id.as_deref()?;
    posters.get(show).copied().map(str::to_string)
}

fn show_row(show: &RawShow, episodes: &[&RawItem], ledgers: &Ledgers) -> ElementRow {
    let treatments = of_show(show, ledgers);
    let stats = ep_stats(&show.id, episodes, ledgers);
    ElementRow {
        id: show.id.clone(),
        kind: "series".to_string(),
        title: show.title.clone(),
        poster: show.poster.clone(),
        year: show.year.map(|year| year as u32),
        genre: show.genre.clone(),
        duration_ms: None,
        season_count: Some(stats.seasons as u32),
        overall: overall_of(&treatments).to_string(),
        treatments,
        ep_stats: Some(stats),
    }
}

fn ep_stats(show_id: &str, episodes: &[&RawItem], ledgers: &Ledgers) -> EpStats {
    let seasons: HashSet<i64> = episodes.iter().filter_map(|ep| ep.season).collect();
    EpStats {
        episodes: episodes.len() as i64,
        probed: count(episodes, |ep| ledgers.probed.contains(&ep.id)),
        storyboarded: count(episodes, |ep| is_done(ledgers.storyboard.get(&ep.id))),
        seasons: seasons.len() as i64,
        marker_seasons: count(&seasons, |season| {
            is_done(ledgers.season_markers(show_id, **season))
        }),
    }
}

fn count<I: IntoIterator>(all: I, wanted: impl Fn(&I::Item) -> bool) -> i64 {
    all.into_iter().filter(wanted).count() as i64
}

#[cfg(test)]
mod tests {
    use super::*;

    fn item(id: &str, kind: &str, show: Option<&str>) -> RawItem {
        RawItem {
            id: id.into(),
            kind: kind.into(),
            title: "Some Title".into(),
            year: Some(2020),
            duration_ms: Some(6_000_000),
            show_id: show.map(str::to_string),
            show_title: None,
            season: None,
            episode: None,
            episode_title: None,
            has_meta: false,
            poster: Some("own.jpg".into()),
            genre: None,
        }
    }

    fn show(id: &str, poster: Option<&str>) -> RawShow {
        RawShow {
            id: id.into(),
            title: "Some Show".into(),
            year: None,
            has_meta: true,
            poster: poster.map(str::to_string),
            genre: None,
        }
    }

    fn poster_of(rows: &[ElementRow], id: &str) -> Option<String> {
        rows.iter().find(|row| row.id == id).unwrap().poster.clone()
    }

    #[test]
    fn an_episode_wears_the_poster_of_its_show_and_a_film_its_own() {
        let items = [
            item("m1", "movie", None),
            item("e1", "episode", Some("s1")),
            item("e2", "episode", Some("s2")),
            item("e3", "episode", None),
        ];
        let shows = [show("s1", Some("show.jpg")), show("s2", None)];

        let rows = element_rows(&items, &shows, &Ledgers::default());

        assert_eq!(poster_of(&rows, "m1").as_deref(), Some("own.jpg"));
        assert_eq!(poster_of(&rows, "e1").as_deref(), Some("show.jpg"));
        assert_eq!(poster_of(&rows, "e2"), None);
        assert_eq!(poster_of(&rows, "e3"), None);
    }

    #[test]
    fn a_show_counts_only_its_own_episodes_and_each_season_once() {
        let numbered = |id: &str, show: Option<&str>, season: i64| RawItem {
            season: Some(season),
            ..item(id, "episode", show)
        };
        let items = [
            numbered("e1", Some("s1"), 1),
            numbered("e2", Some("s1"), 1),
            numbered("e3", Some("s1"), 2),
            numbered("e4", Some("s2"), 7),
            numbered("e5", None, 9),
            item("m1", "movie", Some("s1")),
        ];
        let shows = [show("s1", None), show("s2", None), show("s3", None)];

        let rows = element_rows(&items, &shows, &Ledgers::default());

        let counts: Vec<(i64, i64)> = rows
            .iter()
            .filter_map(|row| row.ep_stats.as_ref())
            .map(|stats| (stats.episodes, stats.seasons))
            .collect();
        assert_eq!(counts, [(3, 2), (1, 1), (0, 0)]);
    }
}
