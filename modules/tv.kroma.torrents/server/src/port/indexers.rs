//! The two indexer points this module calls: the authenticated `.torrent` fetch,
//! and the indexer names the download queue labels its rows with.

use kroma::host::HostCtx;

use super::answered;
use crate::points::indexer::{db, torrent_fetch, FetchAsk, IndexerRef};

/// The `.torrent` bytes for `url` through the indexer's authenticated session, or
/// `None` when this indexer needs no authenticated fetch and the caller should do
/// a plain GET. An error means the authenticated fetch itself failed, which a
/// plain GET would not fix, so it must not be swallowed.
pub fn fetch_torrent(
    host: &dyn HostCtx,
    indexer_id: &str,
    url: &str,
) -> anyhow::Result<Option<Vec<u8>>> {
    let Ok(peer) = torrent_fetch::Peer::one(host) else {
        return Ok(None);
    };
    let ask = FetchAsk {
        indexer_id: indexer_id.to_owned(),
        url: url.to_owned(),
    };
    answered(peer.fetch(&ask))
}

/// Every configured indexer, for labelling the queue with its name. An absent
/// indexer module leaves the rows unlabelled rather than failing the page.
pub fn names(host: &dyn HostCtx) -> Vec<IndexerRef> {
    db::Peer::one(host)
        .and_then(|peer| peer.list())
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma::host::testing::StubHost;

    #[test]
    fn an_absent_indexer_module_degrades_rather_than_failing() {
        let host = StubHost::new();

        assert_eq!(
            fetch_torrent(&host, "idx-1", "http://t/f.torrent").unwrap(),
            None
        );
        assert!(names(&host).is_empty());
    }
}
