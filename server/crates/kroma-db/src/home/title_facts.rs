//! What a movie or a show is ranked on, read for the whole catalogue at once:
//! no title is hydrated (no files, tracks or art) to be scored.

use anyhow::Result;
use rusqlite::Row;
use serde::Deserialize;

use crate::media::present_show;
use crate::{Pool, Statements};

/// One movie or show as the recommender sees it.
#[derive(Debug, Clone, Default, PartialEq)]
pub struct TitleFacts {
    pub id: String,
    pub title: String,
    pub show: bool,
    pub library: String,
    pub tmdb_id: Option<u64>,
    pub year: Option<u32>,
    pub runtime_ms: Option<i64>,
    /// Unix seconds, `0` when the stamp cannot be read.
    pub added_at: i64,
    /// Provider genre ids, aligned with `genre_names` when both are stored.
    pub genre_ids: Vec<u32>,
    pub genre_names: Vec<String>,
    /// In billing order.
    pub cast: Vec<String>,
    pub directors: Vec<String>,
    pub rating: Option<f32>,
    pub has_backdrop: bool,
    pub has_overview: bool,
    /// Episodes on disk, `0` for a movie.
    pub episodes: u32,
    /// TMDB's thematic tags, in its order.
    pub keywords: Vec<String>,
    /// The TMDB collection a film belongs to: its saga.
    pub collection: Option<u64>,
    /// How many votes `rating` averages, when TMDB said.
    pub votes: Option<u32>,
    /// The TMDB ids TMDB recommends beside this title, the closest first.
    pub also_liked: Vec<u64>,
    /// The companies that made a film, or the networks that air a show.
    pub studios: Vec<String>,
}

const MAX_CAST: usize = 8;
const MAX_DIRECTORS: usize = 3;
const MAX_STUDIOS: usize = 2;

#[derive(Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
struct Slim {
    tmdb_id: u64,
    genres: Vec<String>,
    tmdb_genre_ids: Vec<u32>,
    rating: Option<f32>,
    backdrop_url: Option<String>,
    overview: Option<String>,
    cast: Vec<Named>,
    crew: Vec<Crew>,
    studios: Vec<String>,
    taste: Taste,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Taste {
    keywords: Vec<String>,
    collection: Option<u64>,
    votes: Option<u32>,
    #[serde(rename = "alsoLiked")]
    also_liked: Vec<u64>,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Named {
    name: String,
}

#[derive(Deserialize, Default)]
#[serde(default)]
struct Crew {
    name: String,
    job: String,
}

const MOVIES: &str = "SELECT id, year, duration_ms, \
       CAST(strftime('%s', added_at) AS INTEGER), library, metadata, 0, title \
     FROM items WHERE kind != 'episode' AND absent_since IS NULL";

const SHOWS: &str = concat!(
    "SELECT s.id, s.year, NULL, \
       CAST(strftime('%s', s.added_at) AS INTEGER), s.library, s.metadata, \
       (SELECT COUNT(*) FROM items i WHERE i.show_id = s.id AND i.absent_since IS NULL), s.title \
     FROM shows s WHERE ",
    present_show!()
);

/// Every movie and loose video, then every show. Never an episode.
pub fn title_facts(pool: &Pool) -> Result<Vec<TitleFacts>> {
    let conn = pool.get()?;
    let mut titles: Vec<TitleFacts> = conn.query_map(MOVIES, [], title)?;
    let shows: Vec<TitleFacts> = conn.query_map(SHOWS, [], title)?;
    titles.extend(shows.into_iter().map(|facts| TitleFacts {
        show: true,
        ..facts
    }));
    Ok(titles)
}

fn title(r: &Row<'_>) -> rusqlite::Result<TitleFacts> {
    let blob: Option<String> = r.get(5)?;
    let slim: Slim = blob
        .and_then(|json| serde_json::from_str(&json).ok())
        .unwrap_or_default();
    Ok(TitleFacts {
        id: r.get(0)?,
        year: r.get(1)?,
        runtime_ms: r.get(2)?,
        added_at: r.get::<_, Option<i64>>(3)?.unwrap_or(0).max(0),
        library: r.get(4)?,
        episodes: r.get(6)?,
        title: r.get(7)?,
        ..enriched(slim)
    })
}

fn enriched(slim: Slim) -> TitleFacts {
    TitleFacts {
        tmdb_id: (slim.tmdb_id != 0).then_some(slim.tmdb_id),
        genre_ids: slim.tmdb_genre_ids,
        genre_names: slim.genres,
        cast: named(slim.cast.into_iter().map(|member| member.name), MAX_CAST),
        directors: named(directing(slim.crew), MAX_DIRECTORS),
        rating: slim.rating.filter(|r| *r > 0.0),
        has_backdrop: slim.backdrop_url.is_some(),
        has_overview: slim.overview.is_some_and(|o| !o.trim().is_empty()),
        keywords: named(slim.taste.keywords.into_iter(), usize::MAX),
        collection: slim.taste.collection,
        votes: slim.taste.votes,
        also_liked: slim.taste.also_liked,
        studios: named(slim.studios.into_iter(), MAX_STUDIOS),
        ..TitleFacts::default()
    }
}

fn directing(crew: Vec<Crew>) -> impl Iterator<Item = String> {
    crew.into_iter()
        .filter(|member| matches!(member.job.as_str(), "Director" | "Creator"))
        .map(|member| member.name)
}

fn named(names: impl Iterator<Item = String>, most: usize) -> Vec<String> {
    names
        .filter(|name| !name.trim().is_empty())
        .take(most)
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::home::test_support::seeded;
    use rusqlite::params;

    fn by_id(pool: &Pool, id: &str) -> TitleFacts {
        title_facts(pool)
            .unwrap()
            .into_iter()
            .find(|t| t.id == id)
            .unwrap()
    }

    #[test]
    fn a_movie_reads_its_genres_people_and_stamps() {
        let pool = seeded();
        pool.execute(
                "INSERT INTO items (id,kind,title,year,duration_ms,container,library,added_at,metadata) \
                 VALUES ('heat','movie','Heat',1995,10200000,'mkv','lib','2026-01-02T00:00:00Z',?1)",
                params![serde_json::json!({
                    "tmdbId": 949, "tmdbUrl": "x", "rating": 8.3, "overview": "A crew.",
                    "backdropUrl": "/b.webp", "genres": ["Crime", "Drama"], "tmdbGenreIds": [80, 18],
                    "cast": [{ "name": "Al Pacino" }, { "name": "Robert De Niro" }],
                    "crew": [{ "name": "Michael Mann", "job": "Director" }, { "name": "Dante Spinotti", "job": "Director of Photography" }]
                })
                .to_string()],
            )
            .unwrap();

        let heat = by_id(&pool, "heat");

        assert!(!heat.show);
        assert_eq!(heat.title, "Heat");
        assert_eq!(heat.tmdb_id, Some(949));
        assert_eq!(heat.genre_ids, [80, 18]);
        assert_eq!(heat.cast, ["Al Pacino", "Robert De Niro"]);
        assert_eq!(heat.directors, ["Michael Mann"]);
        assert_eq!(heat.rating, Some(8.3));
        assert_eq!(heat.runtime_ms, Some(10_200_000));
        assert!(heat.has_backdrop && heat.has_overview);
        assert_eq!(heat.added_at, 1_767_312_000);
    }

    #[test]
    fn a_movie_nobody_rated_yet_has_no_rating() {
        let pool = seeded();
        pool.sql("UPDATE items SET metadata = json_set(metadata, '$.rating', 0.0) WHERE id = 'c1'");

        assert_eq!(by_id(&pool, "c1").rating, None);
    }

    #[test]
    fn a_movie_reads_what_tmdb_keeps_for_the_recommender_and_its_first_two_studios() {
        let pool = seeded();
        pool.execute(
                "INSERT INTO items (id,kind,title,year,duration_ms,container,library,added_at,metadata) \
                 VALUES ('dune','movie','Dune',2021,9300000,'mkv','lib','2026-01-02T00:00:00Z',?1)",
                params![serde_json::json!({
                    "tmdbId": 438631, "tmdbUrl": "x",
                    "studios": ["Legendary Pictures", "Warner Bros.", "Villeneuve Films"],
                    "taste": { "keywords": ["desert", "", "spice"], "collection": 726871, "votes": 12418, "alsoLiked": [693134, 841] }
                })
                .to_string()],
            )
            .unwrap();

        let dune = by_id(&pool, "dune");

        assert_eq!(dune.keywords, ["desert", "spice"]);
        assert_eq!(dune.collection, Some(726871));
        assert_eq!(
            (dune.votes, dune.also_liked),
            (Some(12418), vec![693134, 841])
        );
        assert_eq!(dune.studios, ["Legendary Pictures", "Warner Bros."]);
    }

    #[test]
    fn a_show_counts_its_episodes_and_an_episode_is_never_a_title() {
        let pool = seeded();

        let all = title_facts(&pool).unwrap();
        let show = all.iter().find(|t| t.id == "sh1").unwrap();

        assert!(show.show);
        assert_eq!(show.episodes, 1);
        assert_eq!(show.genre_names, ["Horror"]);
        assert!(all.iter().all(|t| t.id != "e1"));
    }

    #[test]
    fn a_title_nothing_enriched_reads_as_bare_facts() {
        let pool = seeded();

        let bare = by_id(&pool, "nogen");

        assert_eq!(bare.tmdb_id, None);
        assert!(bare.genre_names.is_empty() && bare.cast.is_empty());
        assert!(bare.keywords.is_empty() && bare.studios.is_empty() && bare.collection.is_none());
        assert!(bare.votes.is_none() && bare.also_liked.is_empty());
        assert!(!bare.has_backdrop && !bare.has_overview);
        assert_eq!(bare.rating, None);
    }

    #[test]
    fn a_title_whose_added_date_cannot_be_read_counts_as_the_oldest() {
        let pool = seeded();

        let show = by_id(&pool, "sh1");

        assert_eq!(show.added_at, 0);
    }
}
