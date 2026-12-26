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

/// Every configured indexer, for labelling the queue with its name: none while no
/// indexer module answers, `None` when the one that does did not say.
pub fn names(host: &dyn HostCtx) -> Option<Vec<IndexerRef>> {
    match db::Peer::one(host) {
        Ok(peer) => peer.list().ok(),
        Err(_) => Some(Vec::new()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma::host::testing::StubHost;
    use kroma::testing::{Fake, blocking};
    use serde_json::json;

    async fn with_indexers(fetch: Fake<torrent_fetch::Point>) -> StubHost {
        let listed =
            json!([{ "id": "a", "name": "A", "kind": "torznab", "priority": 30, "enabled": true }]);
        let indexers: Vec<IndexerRef> = serde_json::from_value(listed).unwrap();
        let db =
            Fake::<db::Point>::new().answers::<db::method::List>(move |_| Ok(indexers.clone()));
        db.serve(fetch.serve(StubHost::new()).await).await
    }

    #[test]
    fn an_absent_indexer_module_degrades_rather_than_failing() {
        let host = StubHost::new();

        assert_eq!(
            fetch_torrent(&host, "idx-1", "http://t/f.torrent").unwrap(),
            None
        );
        assert_eq!(names(&host).unwrap().len(), 0);
    }

    #[tokio::test]
    async fn a_torrent_comes_through_the_indexer_session_and_its_name_labels_the_queue() {
        let fetch = Fake::new()
            .answers::<torrent_fetch::method::Fetch>(|ask| Ok(Some(ask.url.into_bytes())));
        let host = with_indexers(fetch).await;

        let (fetched, listed) = blocking(move || {
            (
                fetch_torrent(&host, "a", "http://t/f.torrent"),
                names(&host),
            )
        })
        .await;

        assert_eq!(fetched.unwrap(), Some(b"http://t/f.torrent".to_vec()));
        assert_eq!(
            listed
                .unwrap()
                .iter()
                .map(|indexer| indexer.name.as_str())
                .collect::<Vec<_>>(),
            ["A"]
        );
    }

    #[tokio::test]
    async fn a_fetch_the_indexer_refused_is_not_mistaken_for_one_it_does_not_need() {
        let fetch = Fake::new().answers::<torrent_fetch::method::Fetch>(|_| {
            Err(kroma::Error::bad_request("the session expired"))
        });
        let host = with_indexers(fetch).await;

        let fetched = blocking(move || fetch_torrent(&host, "a", "http://t/f.torrent")).await;

        assert!(fetched.is_err());
    }
}
