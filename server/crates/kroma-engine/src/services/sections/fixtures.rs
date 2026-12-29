use std::borrow::Borrow;
use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};

use time::Weekday;

use super::board::Board;
use super::context::{Context, PartOfDay};
use crate::db::{Engagement, TitleFacts};
use crate::model::Section;
use crate::services::reco::catalog::test_support as facts;
use crate::services::reco::genre::COMEDY;
use crate::services::reco::{Catalog, Taste, Viewer};
use crate::state::SharedState;
use crate::test_support;
use kroma_primitives::now_secs;

static TMDB: AtomicU64 = AtomicU64::new(1000);

pub(super) struct Film<'a> {
    pub(super) id: &'a str,
    pub(super) genres: &'a [u32],
    pub(super) overview: &'a str,
    pub(super) director: &'a str,
    pub(super) days_old: i64,
    pub(super) tmdb: Option<u64>,
    pub(super) year: u32,
}

pub(super) fn film<'a>(id: &'a str, genres: &'a [u32]) -> Film<'a> {
    Film {
        id,
        genres,
        overview: "A story.",
        director: "",
        days_old: 400,
        tmdb: None,
        year: 2015,
    }
}

pub(super) fn stamp(days_old: i64) -> String {
    let at = time::OffsetDateTime::from_unix_timestamp(now_secs() - days_old * 86_400).unwrap();
    at.format(&time::format_description::well_known::Rfc3339).unwrap()
}

fn metadata(film: &Film) -> serde_json::Value {
    let crew = if film.director.is_empty() {
        serde_json::json!([])
    } else {
        serde_json::json!([{ "name": film.director, "job": "Director", "tmdbId": 7, "profileUrl": "/p.webp" }])
    };
    serde_json::json!({
        "tmdbId": film.tmdb.unwrap_or_else(|| TMDB.fetch_add(1, Ordering::Relaxed)),
        "tmdbUrl": "x",
        "title": film.id,
        "overview": film.overview,
        "backdropUrl": "/b.webp",
        "rating": 7.0,
        "genres": [],
        "tmdbGenreIds": film.genres,
        "crew": crew,
    })
}

pub(super) fn seed(state: &SharedState, film: Film) {
    test_support::seed_library(state, "lib-movies", "movies");
    let meta = metadata(&film);
    state
        .db
        .execute(
            &format!(
                "INSERT INTO items (id,kind,title,year,duration_ms,container,library,added_at,metadata) \
                 VALUES ('{id}','movie','{id}',{year},6000000,'mkv','lib-movies','{added}',json('{meta}'))",
                id = film.id,
                year = film.year,
                added = stamp(film.days_old),
                meta = meta.to_string().replace('\'', "''"),
            ),
            [],
        )
        .unwrap();
}

pub(super) fn seed_many(state: &SharedState, prefix: &str, n: usize, genres: &[u32]) -> Vec<String> {
    (0..n)
        .map(|i| {
            let id = format!("{prefix}{i}");
            seed(state, film(&id, genres));
            id
        })
        .collect()
}

pub(super) fn viewer(state: &SharedState, name: &str) -> String {
    crate::db::create_user(&state.db, &format!("{name}@t.dev"), name, "h", &[])
        .unwrap()
        .id
}

/// Sets the clock of `user` where it is another day than in UTC.
pub(super) fn a_day_from_utc(state: &SharedState, user: &str) {
    let morning = now_secs().rem_euclid(86_400) < 12 * 3_600;
    let hours = if morning { -12 } else { 14 };
    state.home.clocks.told(user, Some(hours * 60));
}

pub(super) fn finish(state: &SharedState, user: &str, id: &str) {
    crate::db::mark_watched(&state.db, user, id).unwrap();
    test_support::seed_play(state, user, id, now_secs() - 3_600);
}

pub(super) fn row<'a>(sections: &'a [impl Borrow<Section>], id: &str) -> Option<&'a Section> {
    sections.iter().map(Borrow::borrow).find(|s| s.id == id)
}

pub(super) fn ids_of(section: &Section) -> Vec<&str> {
    section.items.iter().map(|i| i.id()).collect()
}

/// A page over hand-built titles, read at `NOW` on a weekday evening.
pub(super) struct Page {
    pub(super) state: SharedState,
    pub(super) catalog: Catalog,
    pub(super) viewer: Viewer,
    pub(super) ctx: Context,
}

pub(super) const NOW: i64 = 1_700_000_000;
pub(super) const DAY: i64 = 86_400;

impl Page {
    pub(super) fn of(titles: Vec<TitleFacts>) -> Self {
        Self::after(titles, [])
    }

    pub(super) fn after<const N: usize>(titles: Vec<TitleFacts>, history: [(&str, Engagement); N]) -> Self {
        let state = test_support::test_state();
        let catalog = Catalog::build(titles);
        let history = history.map(|(id, done)| (id.to_string(), done)).into();
        let viewer = Viewer {
            user_id: "ada".into(),
            taste: Taste::read(&catalog, &history, NOW),
            history,
            social: HashMap::new(),
            kin: HashMap::new(),
            trending: HashMap::new(),
            learnt: None,
            household: 1,
            world: Vec::new(),
            vectors: HashMap::new(),
            salt: 0,
            now: NOW,
        };
        let ctx = Context {
            month: 3,
            weekday: Weekday::Wednesday,
            part_of_day: PartOfDay::Evening,
            in_progress: Vec::new(),
        };
        Self { state, catalog, viewer, ctx }
    }

    pub(super) fn board(&self) -> Board<'_> {
        Board::new(&self.state, &self.state.db, "en", &self.catalog, &self.viewer, &self.ctx)
    }
}

pub(super) fn plain(id: &str) -> TitleFacts {
    facts::film(id, &[COMEDY], &[], "")
}

pub(super) fn plenty(prefix: &str, n: usize) -> Vec<TitleFacts> {
    (0..n).map(|i| plain(&format!("{prefix}{i:02}"))).collect()
}

pub(super) fn finished() -> Engagement {
    Engagement { started: 1, finished: 1, furthest: 1.0, plays: 1, last_at: NOW, ..Engagement::default() }
}
