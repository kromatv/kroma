use std::collections::HashSet;
use std::iter;
use std::sync::Arc;

use anyhow::anyhow;

use crate::infra::metadata::discover::DiscoverPage;
use crate::infra::workers::share_out;

use super::{Held, Hits};

// The provider claims 500 pages, but past the first few hundred titles they are
// ones nobody has rated and that have no summary in the reader's language.
pub(super) const DEPTH: u32 = 25;
const IN_FLIGHT: usize = 8;
const FRESH_FOR_MS: i64 = 3_600_000;
pub(super) const RETRY_AFTER_MS: i64 = 5 * 60_000;

pub(super) fn list<R>(page: &R, now_ms: i64) -> anyhow::Result<Held<Hits>>
where
    R: Fn(u32) -> Result<DiscoverPage, ()> + Sync,
{
    let first = page(1).map_err(|()| anyhow!("TMDB trending failed"))?;
    let others: Vec<u32> = (2..=first.total_pages.min(DEPTH)).collect();
    let rest = share_out(&others, IN_FLIGHT, |number| page(*number).ok());
    let whole = rest.iter().all(Option::is_some);
    let read = iter::once(first).chain(rest.into_iter().map_while(|page| page));
    let fresh_for = if whole { FRESH_FOR_MS } else { RETRY_AFTER_MS };
    Ok(Held {
        read: Arc::new(rank(read)),
        until_ms: now_ms + fresh_for,
    })
}

pub(super) fn first_page(
    page: Result<DiscoverPage, ()>,
    now_ms: i64,
) -> anyhow::Result<Held<DiscoverPage>> {
    let page = page.map_err(|()| anyhow!("TMDB trending failed"))?;
    Ok(Held {
        read: Arc::new(page),
        until_ms: now_ms + FRESH_FOR_MS,
    })
}

pub(super) fn rank(pages: impl IntoIterator<Item = DiscoverPage>) -> Hits {
    let mut placed = HashSet::new();
    pages
        .into_iter()
        .flat_map(|page| page.hits)
        .filter(|hit| hit.poster_url.is_some() && placed.insert((hit.kind, hit.tmdb_id)))
        .collect()
}
