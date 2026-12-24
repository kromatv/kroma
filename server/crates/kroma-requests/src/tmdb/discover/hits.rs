use crate::model::RequestKind;

use super::super::common::{filled, voted};
use super::super::{IMG, Reader};
use super::wire::{PageResp, RawHit};
use super::{DiscoverHit, DiscoverPage, DiscoverScope, year_of};

// The `()` Err is the unit error threaded up from `tmdb_json` via `?`; callers only
// care ok/err, so a richer error type would add nothing here.
#[allow(clippy::result_unit_err)]
impl Reader<'_> {
    /// Search TMDB. `All` uses multi-search (drops `person` hits); the scoped
    /// variants hit the movie/tv endpoints directly.
    pub fn search(self, scope: DiscoverScope, query: &str, page: u32) -> Result<DiscoverPage, ()> {
        let path = match scope {
            DiscoverScope::Movies => "search/movie",
            DiscoverScope::Shows => "search/tv",
            DiscoverScope::All => "search/multi",
        };
        let asked = [
            ("query", query.to_string()),
            ("include_adult", "false".to_string()),
            ("page", page.max(1).to_string()),
        ];
        Ok(map_page(self.read(path, &asked)?, scope))
    }

    /// This week's trending titles. `All` (movies + shows, page 1) powers the
    /// discover empty-state rails; the scoped variants back the full "trending
    /// movies" / "trending shows" pages with real pagination.
    pub fn trending(self, scope: DiscoverScope, page: u32) -> Result<DiscoverPage, ()> {
        let path = match scope {
            DiscoverScope::Movies => "trending/movie/week",
            DiscoverScope::Shows => "trending/tv/week",
            DiscoverScope::All => "trending/all/week",
        };
        let asked = [("page", page.max(1).to_string())];
        Ok(map_page(self.read(path, &asked)?, scope))
    }
}

// Skips rows with no usable title.
pub(super) fn hit_from(kind: RequestKind, h: RawHit) -> Option<DiscoverHit> {
    let title = h.title.or(h.name)?;
    Some(DiscoverHit {
        kind,
        tmdb_id: h.id,
        title,
        original_title: h.original_title.or(h.original_name).unwrap_or_default(),
        year: year_of(h.release_date.as_deref().or(h.first_air_date.as_deref())),
        poster_url: h.poster_path.map(|p| format!("{IMG}/w342{p}")),
        backdrop_url: h.backdrop_path.map(|p| format!("{IMG}/w780{p}")),
        overview: filled(h.overview),
        rating: voted(h.vote_average),
    })
}

fn map_page(resp: PageResp, scope: DiscoverScope) -> DiscoverPage {
    let hit = |raw: RawHit| hit_from(kind_of(raw.media_type.as_deref(), scope)?, raw);
    DiscoverPage {
        hits: resp.results.into_iter().filter_map(hit).collect(),
        page: resp.page.max(1),
        total_pages: resp.total_pages.max(1),
    }
}

// Multi-search mixes movies and shows with people and collections; a scoped
// search names no media type, the endpoint implies it.
fn kind_of(media_type: Option<&str>, scope: DiscoverScope) -> Option<RequestKind> {
    match (media_type, scope) {
        (Some("movie"), _) | (None, DiscoverScope::Movies) => Some(RequestKind::Movie),
        (Some("tv"), _) | (None, DiscoverScope::Shows) => Some(RequestKind::Show),
        _ => None,
    }
}

#[cfg(test)]
mod tests;
