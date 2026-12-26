//! The media digest: "what's new in the library", batched via a watermark in
//! `settings` rather than emitted per-item (a big re-scan would mean thousands
//! of pushes). New films become one "N new titles" to every account, counting
//! only the films that account may see and naming the one that suits it most;
//! new episodes become one per show, to that show's followers who may see it.
//! The watermark is seeded, not reported, on the first run, so adopting this on
//! an existing library is silent.

use std::collections::{BTreeMap, HashMap, HashSet};

use kroma_db::notifications::AddedTitle;
use kroma_module_host::{HostCtx, HostStorage};

use kroma_domain::{
    ActionSpec, ActionVerb, MediaAddedData, MediaEpisodeData, NotificationEvent,
    NotificationSpec, NotificationSubject, PushCategory, User,
};

use crate::db::{self, TitleAccess};
use crate::services::recommend;
use crate::services::viewer::Viewer;
use crate::state::SharedState;

// Setting holding the ISO-8601 `added_at` we have already reported through.
pub const WATERMARK_KEY: &str = "notifications.digest.since";

// Rows per run; a bigger burst still gets reported across multiple runs (the
// watermark still advances) rather than loaded into memory at once.
const MAX_SCAN: usize = 5_000;

/// What a run did, for the job log.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct DigestSummary {
    pub movies: usize,
    pub shows: usize,
    pub sent: usize,
    pub seeded: bool,
}

/// Report everything added since the watermark, each title only to the
/// accounts that may see it, then advance it.
pub fn run(state: &SharedState) -> anyhow::Result<DigestSummary> {
    let since = state.setting_str(WATERMARK_KEY, "");
    let conn = state.db().get()?;

    // First run on an existing library: adopt the current head and say nothing.
    if since.is_empty() {
        let head = db::notifications::newest_added_at(&conn)?.unwrap_or_default();
        drop(conn);
        set_watermark(state, &head);
        return Ok(DigestSummary {
            seeded: true,
            ..Default::default()
        });
    }

    let added = db::notifications::items_added_since(&conn, &since, MAX_SCAN)?;
    drop(conn);
    if added.is_empty() {
        return Ok(DigestSummary::default());
    }
    // `items_added_since` is newest-first, so the head is the new watermark.
    let newest = added[0].added_at.clone();

    let (movies, episodes) = split(added);
    let readers = readers(state)?;
    let summary = DigestSummary {
        movies: movies.len(),
        shows: episodes.len(),
        sent: announce_movies(state, &readers, &movies)?
            + announce_shows(state, &readers, &episodes)?,
        seeded: false,
    };

    set_watermark(state, &newest);
    Ok(summary)
}

fn set_watermark<S: HostStorage>(state: &S, value: &str) {
    state.set_settings(BTreeMap::from([(
        WATERMARK_KEY.to_string(),
        serde_json::Value::String(value.to_string()),
    )]));
}

// Partitions the additions into standalone titles and episodes grouped by show.
fn split(added: Vec<AddedTitle>) -> (Vec<AddedTitle>, BTreeMap<String, Vec<AddedTitle>>) {
    let mut movies = Vec::new();
    let mut episodes: BTreeMap<String, Vec<AddedTitle>> = BTreeMap::new();
    for item in added {
        match item.show_id.clone() {
            // An episode belongs to its show's followers, not to everyone.
            Some(show_id) if item.kind == "episode" => {
                episodes.entry(show_id).or_default().push(item);
            }
            _ => movies.push(item),
        }
    }
    (movies, episodes)
}

pub(super) fn readers(state: &SharedState) -> anyhow::Result<Vec<Viewer>> {
    let users = db::notifications::recipients(&*state.db.get()?)?;
    users
        .into_iter()
        .map(|user| Viewer::load(state, user))
        .collect()
}

fn sees(reader: &Viewer, access: &HashMap<String, TitleAccess>, id: &str) -> bool {
    access.get(id).is_some_and(|title| reader.sees(title))
}

fn announce_movies(
    state: &SharedState,
    readers: &[Viewer],
    movies: &[AddedTitle],
) -> anyhow::Result<usize> {
    let ids: Vec<String> = movies.iter().map(|movie| movie.id.clone()).collect();
    let access = db::items_access(&state.db, &ids)?;
    let mut audiences: BTreeMap<Vec<usize>, Vec<User>> = BTreeMap::new();
    for reader in readers {
        let seen = (0..movies.len())
            .filter(|&i| sees(reader, &access, &movies[i].id))
            .collect();
        let told = best_first(state, reader, (movies, seen));
        audiences.entry(told).or_default().push(reader.user.clone());
    }
    let sent = audiences.into_iter().map(|(seen, users)| {
        let shown: Vec<&AddedTitle> = seen.into_iter().map(|i| &movies[i]).collect();
        movies_spec(&shown).map_or(0, |spec| super::emit_to(state, &users, &spec))
    });
    Ok(sent.sum())
}

fn best_first(
    state: &SharedState,
    reader: &Viewer,
    (movies, mut seen): (&[AddedTitle], Vec<usize>),
) -> Vec<usize> {
    if seen.len() < 2 {
        return seen;
    }
    let ids: Vec<&str> = seen.iter().map(|&i| movies[i].id.as_str()).collect();
    let best = recommend::suits_most(state, &reader.user.id, &ids).unwrap_or_else(|e| {
        tracing::warn!(error = %e, "digest: cannot tell which new film suits a reader");
        None
    });
    if let Some(at) = best.and_then(|best| ids.iter().position(|id| *id == best)) {
        seen.swap(0, at);
    }
    seen
}

// A single new film names itself and links straight to it; a batch reports the
// count and opens the list.
fn movies_spec(movies: &[&AddedTitle]) -> Option<NotificationSpec> {
    match movies {
        [] => None,
        [movie] => Some(movie_spec(movie)),
        [named, ..] => Some(
            NotificationSpec::new(
                NotificationEvent::MediaAdded,
                "notifications.media.added.title",
                "notifications.media.added.body",
            )
            .param("count", movies.len().to_string())
            .param("title", named.title.clone())
            .data(&MediaAddedData {
                count: movies.len() as u32,
                item_id: None,
            })
            .image(named.poster_url.clone())
            .link("/movies"),
        ),
    }
}

fn movie_spec(movie: &AddedTitle) -> NotificationSpec {
    NotificationSpec::new(
        NotificationEvent::MediaAdded,
        "notifications.media.added.title",
        "notifications.media.addedOne.body",
    )
    .param("title", movie.title.clone())
    .subject(NotificationSubject::movie(&movie.id))
    .data(&MediaAddedData {
        count: 1,
        item_id: Some(movie.id.clone()),
    })
    .link(format!("/movies/{}", movie.id))
    .image(movie.poster_url.clone())
    .push_category(PushCategory::MediaAvailable)
    .action(ActionSpec::says(
        ActionVerb::Watch,
        format!("/movies/{}", movie.id),
    ))
}

fn announce_shows(
    state: &SharedState,
    readers: &[Viewer],
    episodes: &BTreeMap<String, Vec<AddedTitle>>,
) -> anyhow::Result<usize> {
    let ids: Vec<String> = episodes.keys().cloned().collect();
    let access = db::shows_access(&state.db, &ids)?;
    let mut sent = 0;
    for (show_id, eps) in episodes {
        let followers: HashSet<String> =
            db::notifications::followers_of_show(&*state.db.get()?, show_id)?
                .into_iter()
                .collect();
        let told: Vec<User> = readers
            .iter()
            .filter(|reader| followers.contains(&reader.user.id) && sees(reader, &access, show_id))
            .map(|reader| reader.user.clone())
            .collect();
        sent += episode_spec(show_id, eps).map_or(0, |spec| super::emit_to(state, &told, &spec));
    }
    Ok(sent)
}

// One notification per show, to its followers only.
fn episode_spec(show_id: &str, eps: &[AddedTitle]) -> Option<NotificationSpec> {
    let newest = eps.first()?;
    let show_title = newest
        .show_title
        .clone()
        .unwrap_or_else(|| newest.title.clone());
    let single = eps.len() == 1;
    let words = episode_words(eps.len(), newest);
    let page = format!("/shows/{show_id}");
    let spec = NotificationSpec::new(NotificationEvent::MediaEpisode, words.title, words.body)
        .param("title", show_title)
        .param(words.param.0, words.param.1)
        .subject(NotificationSubject::show(show_id))
        .data(&MediaEpisodeData {
            show_id: show_id.to_string(),
            count: eps.len() as u32,
            season: single.then_some(newest.season).flatten(),
            episode: single.then_some(newest.episode).flatten(),
        })
        .link(page.clone())
        .image(newest.poster_url.clone())
        .push_category(PushCategory::MediaAvailable)
        .action(ActionSpec::says(ActionVerb::Watch, page));
    Some(spec)
}

struct EpisodeWords {
    title: &'static str,
    body: &'static str,
    param: (&'static str, String),
}

// "S01E04" for a single episode; a season drop reads as one arrival of
// "4 episodes", not four.
fn episode_words(count: usize, newest: &AddedTitle) -> EpisodeWords {
    match (count, newest.season, newest.episode) {
        (1, Some(s), Some(e)) => EpisodeWords {
            title: "notifications.media.episode.title",
            body: "notifications.media.episode.body",
            param: ("episode", format!("S{s:02}E{e:02}")),
        },
        (n, ..) => EpisodeWords {
            title: "notifications.media.episodeMany.title",
            body: "notifications.media.episodeMany.body",
            param: ("count", n.to_string()),
        },
    }
}

#[cfg(test)]
mod tests;
