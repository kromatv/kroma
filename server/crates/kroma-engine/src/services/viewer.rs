//! Who a title is shown to: an account with its library grant (ACCT-20) and
//! the maturity ceiling it is held to (ACCT-109). Both rules live on one type
//! so a caller that applies one cannot forget the other.

use std::collections::{HashMap, HashSet};

use crate::db::TitleAccess;
use crate::domain::{
    Ceiling, CountryRatings, Kind, LibraryScope, MediaCard, MediaItem, Metadata, SectionItem, Show,
    TitleRule, User, Weighed,
};
use crate::services::account_cache::Profile;
use crate::services::settings;
use crate::state::SharedState;

/// The account a request is answered for, and what is kept from it.
#[derive(Debug, Clone)]
pub struct Viewer {
    pub user: User,
    pub ceiling: Ceiling,
    /// The titles an admin blocked or allowed for this profile, by film or
    /// show id.
    pub rules: HashMap<String, TitleRule>,
}

/// The ratings of the shows behind a list's episodes, by show id: an episode
/// is held to its show's rating (ACCT-103).
pub type ShowRatings = HashMap<String, TitleAccess>;

impl Viewer {
    /// `user` with the ceiling, ratings country and title rules stored for it.
    /// A profile with no ratings country of its own reads the household's
    /// (ACCT-154). Blocking: it reads the database when the account cache
    /// does not hold them.
    pub fn load(state: &SharedState, user: User) -> anyhow::Result<Viewer> {
        let profile = state.account_cache.profile(&user.id)?;
        Ok(Viewer::of(state, user, profile))
    }

    /// `user` held to `profile`, as [`Viewer::load`] reads it.
    pub fn of(state: &SharedState, user: User, profile: Profile) -> Viewer {
        let server = settings::metadata_country(&state.settings, &state.config);
        let Profile {
            maturity,
            rules,
            owner_region,
            ..
        } = profile;
        let reader = maturity.ratings_country.unwrap_or_else(|| {
            settings::household_country_with(&state.settings, &state.config, || owner_region)
        });
        Viewer {
            rules,
            ceiling: Ceiling {
                level: maturity.level,
                reader,
                server,
            },
            user,
        }
    }

    /// Whether a ceiling or a blocked title keeps anything from this account.
    /// An account with a management right reaches every title through the
    /// console, so it is never held to either (ACCT-151).
    pub fn is_held(&self) -> bool {
        let blocks = self.rules.values().any(|rule| *rule == TitleRule::Block);
        !self.user.is_any_admin() && (blocks || !self.ceiling.hides_nothing())
    }

    /// Nothing is kept from this account, by grant or by ceiling.
    pub fn sees_everything(&self) -> bool {
        self.user.sees_every_library() && !self.is_held()
    }

    /// Neither a grant nor a ceiling keeps anything from this account, so a
    /// list it is handed needs no filter.
    pub fn keeps_nothing(&self) -> bool {
        !self.is_held()
            && (self.user.sees_every_library() || self.user.libraries == LibraryScope::All)
    }

    pub fn sees_library(&self, library: &str) -> bool {
        self.user.sees_library(library)
    }

    pub fn sees(&self, title: &TitleAccess) -> bool {
        self.sees_library(&title.library) && self.admits_title(title)
    }

    pub fn sees_show(&self, show: &Show) -> bool {
        self.sees_library(&show.library) && self.admits_metadata(&show.id, show.metadata.as_ref())
    }

    /// A film by its own metadata, an episode by its show's in `shows`. An
    /// episode whose show is missing from `shows` counts as unrated.
    pub fn sees_item(&self, item: &MediaItem, shows: &ShowRatings) -> bool {
        if !self.sees_library(&item.library) {
            return false;
        }
        if !self.is_held() {
            return true;
        }
        match item.kind {
            Kind::Episode => item
                .show_id
                .as_deref()
                .and_then(|id| shows.get(id))
                .is_some_and(|show| self.admits_title(show)),
            _ => self.admits_metadata(&item.id, item.metadata.as_ref()),
        }
    }

    /// A film's card by its own metadata. An episode is held to its show's
    /// rating, which its card does not carry, so an episode's card is kept
    /// from any account a ceiling or a block holds.
    pub fn sees_film(&self, card: &MediaCard) -> bool {
        let judged = card.kind != Kind::Episode || !self.is_held();
        judged
            && self.sees_library(&card.library)
            && self.admits_metadata(&card.id, card.metadata.as_ref())
    }

    /// A home or search entry, which is always a film or a show.
    pub fn sees_entry(&self, entry: &SectionItem) -> bool {
        match entry {
            SectionItem::Movie { item } => self.sees_item(item, &ShowRatings::new()),
            SectionItem::Show { show } => self.sees_show(show),
        }
    }

    /// The ids among `titles` this account sees, for a filter that runs where
    /// the titles themselves are not at hand (the search index).
    pub fn seen_ids(&self, titles: &HashMap<String, TitleAccess>) -> HashSet<String> {
        titles
            .iter()
            .filter(|(_, title)| self.sees(title))
            .map(|(id, _)| id.clone())
            .collect()
    }

    /// Whether a title's badge must be recomputed for this account: the one
    /// stored was picked for the household's own country.
    pub fn reads_elsewhere(&self) -> bool {
        self.ceiling.reader != self.ceiling.server
    }

    /// Nothing is kept from this account and it reads its badges in the
    /// household's ratings country, so a list held for every viewer is handed
    /// to it as it is.
    pub fn takes_shared_lists(&self) -> bool {
        self.keeps_nothing() && !self.reads_elsewhere()
    }

    /// Point a title's badge at this account's ratings country (ACCT-105).
    pub fn relabel(&self, meta: Option<&mut Metadata>) {
        if let Some(meta) = meta.filter(|_| self.reads_elsewhere()) {
            self.ceiling.relabel(meta);
        }
    }

    pub fn relabel_entry(&self, entry: &mut SectionItem) {
        match entry {
            SectionItem::Movie { item } => self.relabel(item.metadata.as_mut()),
            SectionItem::Show { show } => self.relabel(show.metadata.as_mut()),
        }
    }

    fn admits_title(&self, title: &TitleAccess) -> bool {
        let weighed = Weighed {
            ratings: &title.ratings,
            legacy: title.certification.as_deref(),
            genres: &title.genres,
        };
        self.admits(&title.title, weighed)
    }

    fn admits_metadata(&self, title: &str, meta: Option<&Metadata>) -> bool {
        let no_ratings = CountryRatings::new();
        let unknown = Weighed {
            ratings: &no_ratings,
            legacy: None,
            genres: &[],
        };
        let weighed = meta.map_or(unknown, |m| Weighed {
            ratings: &m.ratings,
            legacy: m.certification.as_deref(),
            genres: &m.tmdb_genre_ids,
        });
        self.admits(title, weighed)
    }

    fn admits(&self, title: &str, weighed: Weighed<'_>) -> bool {
        if !self.is_held() {
            return true;
        }
        match self.rules.get(title) {
            Some(TitleRule::Block) => false,
            Some(TitleRule::Allow) => true,
            None => self.ceiling.admits_title(weighed),
        }
    }
}

#[cfg(test)]
mod tests;
