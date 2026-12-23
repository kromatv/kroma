//! LLM authorship of personalized home sections: turn a user's taste [`Cluster`]s
//! into a small set of catchy, localized section names + an English "vibe" query
//! the embedder resolves to real catalog items. Also the evolving natural-language
//! taste profile. Prompt building + response parsing live here (pure + tested);
//! the orchestration (iterate users, call the model, persist) is the
//! `sections.personalize` job in [`crate::services::jobs`].

use serde::{Deserialize, Serialize};

use crate::db::{self, Pool};
use crate::i18n;

use super::language_name::language_name;
pub use super::localized::Localized;
use super::taste::Cluster;

mod genre;
mod reply;

pub use reply::parse_response;
pub(crate) use reply::{outermost, slug};

// How many sections we ask the model for (and cap to).
const MAX_SECTIONS: usize = 6;

/// A personalized section authored by the LLM and cached per user. `query` is the
/// embedding search phrase (English vibe); `title`/`reason` carry every language.
/// Stored as a JSON array in `user_taste.sections`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GenSection {
    pub key: String,
    pub title: Localized,
    pub query: String,
    #[serde(default)]
    pub reason: Localized,
    /// TMDB's English genre names for what the row promises.
    #[serde(default)]
    pub genres: Vec<String>,
    /// `movies`, `shows`, or anything else for both.
    #[serde(default)]
    pub form: Form,
}

/// What a row is a shelf of. A heading saying "Series" over a shelf of films is
/// as wrong as one saying horror over a comedy, so the row is filtered to it.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Form {
    Movies,
    Shows,
    #[default]
    #[serde(other)]
    Both,
}

impl Form {
    /// The subject kinds a shelf of this form may draw from.
    pub fn kinds(self) -> &'static [&'static str] {
        match self {
            Self::Movies => &["item"],
            Self::Shows => &["show"],
            Self::Both => &["item", "show"],
        }
    }
}

/// Load a user's cached personalized sections (empty if none / malformed).
pub fn load(pool: &Pool, user_id: &str) -> Vec<GenSection> {
    let Ok(Some((_, json))) = db::get_user_taste(pool, user_id) else {
        return Vec::new();
    };
    serde_json::from_str(&json).unwrap_or_default()
}

/// The sections of [`load`] a home shows: those that name a genre.
pub fn shown(pool: &Pool, user_id: &str) -> Vec<GenSection> {
    let mut sections = load(pool, user_id);
    sections.retain(|row| !row.genres.is_empty());
    sections
}

/// Build the (system, user) prompt for one user's clusters. `locale` is the
/// account's UI language code (`"fr"`/`"en"`); `prev_profile` is last run's
/// profile, if any, so the model refines rather than restarts.
pub fn build_prompt(
    locale: &str,
    prev_profile: Option<&str>,
    clusters: &[Cluster],
    vocabulary: &[String],
) -> (String, String) {
    (
        system_prompt(locale, vocabulary),
        user_prompt(prev_profile, clusters),
    )
}

fn in_each_language(spelled: impl Fn(&str) -> String) -> String {
    let each: Vec<String> = i18n::content_locales()
        .iter()
        .map(|locale| spelled(locale))
        .collect();
    each.join(", ")
}

fn system_prompt(locale: &str, vocabulary: &[String]) -> String {
    let rules = rules(&language_name(locale), &vocabulary.join(", "));
    let shape = in_each_language(|l| format!("\"{l}\": string"));
    format!(
        "You are the personalization curator for a home-media library. From a viewer's \
         taste groups you write a short taste profile and name a few personalized rows for \
         their home screen.\n\
         Reply with STRICT JSON only no prose, no markdown, no code fences shaped exactly:\n\
         {{\"profile\": string, \"sections\": [{{\"title\": {{{shape}}}, \"query\": string, \"genres\": [string], \"form\": string, \"reason\": {{{shape}}}}}]}}\n\
         Rules:\n{rules}"
    )
}

fn rules(lang: &str, genres: &str) -> String {
    let langs = in_each_language(|l| format!("\"{l}\" ({})", language_name(l)));
    format!(
        "- Write \"profile\" (2-3 sentences) in {lang}.\n\
         - \"title\" and \"reason\" are objects carrying that text in EVERY one of \
         these languages: {langs}.\n\
         - A \"title\" is a home-screen row name: a PLURAL noun for what is on the \
         shelf, qualified by an adjective or by a short phrase naming the mood or the \
         occasion. Two to eight words, playful, idiomatic.\n\
         - NEVER name a row by listing the group's genres: \"Drama and Adventure\" is \
         a genre list, not a row name. The genres tell you what the group IS, never \
         what to call it. No two genres joined by \"and\" or \"et\", no naming of the \
         audience (Fans, Lovers, Enthusiasts), never singular.\n\
         - Those are patterns, not a menu: every title you return must be your own \
         wording, invented for THESE groups. Reusing an example verbatim is a failure.\n\
         - \"genres\": one to three, VERBATIM from this list and nothing \
         else, naming what the row actually holds. The row is filtered to them, so a \
         row that names none is dropped and a genre you did not mean empties it. The \
         list is this library's own: {genres}.\n\
         - \"form\": \"movies\" if the row is films, \"shows\" if it is series, \
         \"both\" if it is either. The row is filtered to it, so name the form \
         the title claims: a title saying Series with a form of movies is a lie the \
         reader sees.\n\
         - \"reason\": one short clause ('because you …').\n\
         - \"query\": an ENGLISH phrase (5-12 words) describing the vibe/genre/mood, used to \
         search the library by meaning. Do NOT put specific movie titles in \"query\".\n\
         - Give between 3 and {MAX_SECTIONS} distinct sections covering the groups below."
    )
}

fn user_prompt(prev_profile: Option<&str>, clusters: &[Cluster]) -> String {
    let previous = prev_profile
        .filter(|profile| !profile.trim().is_empty())
        .map(|profile| format!("Previous taste profile (refine it): {profile}\n\n"))
        .unwrap_or_default();
    let groups: String = clusters.iter().zip(1..).map(described).collect();
    format!("{previous}Taste groups (from what they've watched):\n{groups}\nReturn the JSON now.")
}

fn described((group, number): (&Cluster, usize)) -> String {
    format!(
        "Group {number}: examples = [{}]; genres = [{}]; keywords = [{}]\n",
        group.titles.join(", "),
        group.genres.join(", "),
        group.keywords.join(", "),
    )
}

#[cfg(test)]
mod tests;
