use anyhow::{anyhow, bail, Result};

use kroma::host::HostCtx;
use kroma::http::address::web_target;
use kroma::http::Fetch;

use super::gate::{active_proxy_url, vpn_sealed_expected};
use crate::db;

const PURPOSE: &str = "torrent-file";
const CALL_SECS: u32 = 10;

/// A link that answered with something other than a `.torrent`: a login or
/// details page, a challenge, an error document. Fetching it again does not
/// change that, and neither does handing it to another client.
#[derive(Debug)]
pub(crate) struct NotATorrent(String);

impl NotATorrent {
    fn from_body(body: &[u8]) -> Self {
        Self(format!(
            "indexer did not return a .torrent file (got {} bytes of something else)",
            body.len()
        ))
    }
}

impl std::fmt::Display for NotATorrent {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for NotATorrent {}

pub(super) fn fetch_torrent_for(host: &dyn HostCtx, row: &db::DownloadRow) -> Result<Vec<u8>> {
    // Trackers behind Cloudflare intermittently drop the TLS connection
    // (`curl (35) SSL_ERROR_ZERO_RETURN`, reset, timeout) and a fresh attempt
    // almost always succeeds. Content errors are NOT retried.
    let mut last = None;
    for attempt in 0..3u64 {
        if attempt > 0 {
            std::thread::sleep(std::time::Duration::from_millis(600 * attempt));
        }
        match fetch_torrent_once(host, row) {
            Ok(bytes) => return Ok(bytes),
            Err(e) if is_transient_fetch(&e) => {
                tracing::warn!(id = %row.id, attempt = attempt + 1, error = %format!("{e:#}"), "torrent fetch transient failure; retrying");
                last = Some(e);
            }
            Err(e) => return Err(e),
        }
    }
    Err(last.unwrap_or_else(|| anyhow!("torrent fetch failed")))
}

// Private trackers cookie-gate the download, so a built-in indexer is fetched
// through its authenticated Cardigann session rather than plainly.
fn fetch_torrent_once(host: &dyn HostCtx, row: &db::DownloadRow) -> Result<Vec<u8>> {
    if let Some(indexer_id) = &row.indexer_id {
        if let Some(bytes) =
            crate::port::indexers::fetch_torrent(host, indexer_id, &row.magnet_or_url)?
        {
            return checked(bytes);
        }
    }
    fetch_torrent_file(host, &row.magnet_or_url)
}

fn checked(bytes: Vec<u8>) -> Result<Vec<u8>> {
    if !crate::torrent_file::is_torrent(&bytes) {
        return Err(NotATorrent::from_body(&bytes).into());
    }
    Ok(bytes)
}

fn is_transient_fetch(err: &anyhow::Error) -> bool {
    let msg = format!("{err:#}");
    msg.contains("curl exit")
        || msg.contains("SSL")
        || msg.contains("timed out")
        || msg.contains("Connection reset")
        || msg.contains("empty response")
}

pub(super) fn fetch_torrent_file(host: &dyn HostCtx, url: &str) -> Result<Vec<u8>> {
    let resp = route(host, url)?.max_time(CALL_SECS).get(url)?.ensure_ok()?;
    if resp.body.is_empty() {
        bail!("indexer returned an empty response");
    }
    checked(resp.body)
}

// The URL carries the indexer's passkey, so an error names its host only.
fn route(host: &dyn HostCtx, url: &str) -> Result<Fetch> {
    let target = web_target(url).ok_or_else(|| anyhow!("not an http or https link"))?;
    if target.is_local() {
        return Ok(Fetch::new().purpose(PURPOSE));
    }
    match active_proxy_url(host) {
        Some(proxy) => Ok(Fetch::new().purpose(PURPOSE).socks5(proxy)),
        None if vpn_sealed_expected(host) => bail!(
            "the VPN is configured but not running, so {} is not fetched directly",
            target.host
        ),
        None => Ok(Fetch::new().purpose(PURPOSE)),
    }
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use kroma::host::testing::StubHost;

    use super::*;
    use crate::test_support::counting_http_echo;

    const PRIVATE_LINK: &str = "https://tracker.example.org/download.php?id=1&passkey=SECRET";

    fn vpn_configured_but_down() -> StubHost {
        StubHost::new().with_network_seal(kroma::host::NetworkSeal::Down)
    }

    #[test]
    fn a_torrent_link_is_not_fetched_directly_while_the_vpn_is_configured_but_down() {
        let host = vpn_configured_but_down();

        let err = route(&host, PRIVATE_LINK).err().unwrap().to_string();

        assert!(err.contains("tracker.example.org"), "{err}");
        assert!(!err.contains("SECRET"), "{err}");
    }

    #[test]
    fn an_indexer_on_the_local_network_stays_reachable_while_the_vpn_is_down() {
        let host = vpn_configured_but_down();

        assert!(route(&host, "http://192.168.1.20:9117/dl/x.torrent?apikey=K").is_ok());
        assert!(route(&host, "http://jackett:9117/dl/x.torrent").is_ok());
    }

    #[test]
    fn without_a_vpn_a_torrent_link_goes_out_directly() {
        assert!(route(&StubHost::new(), PRIVATE_LINK).is_ok());
    }

    #[test]
    fn a_page_in_place_of_a_torrent_is_told_apart_without_repeating_its_text() {
        let page = b"<!DOCTYPE html><html><body>Please log in</body></html>".to_vec();

        let err = checked(page).unwrap_err();

        assert!(err.is::<NotATorrent>());
        assert!(!err.to_string().contains("Please log in"), "{err}");
    }

    #[test]
    #[cfg_attr(
        target_family = "wasm",
        ignore = "binds a test server, and a component holds no socket"
    )]
    fn a_pasted_link_to_this_machine_is_fetched_but_its_answer_is_never_repeated() {
        let (link, asked) = counting_http_echo("MARKER-PAGE");

        let err = fetch_torrent_file(&StubHost::new(), &link).unwrap_err();

        assert_eq!(asked.load(Ordering::SeqCst), 1);
        assert!(err.is::<NotATorrent>());
        assert!(!format!("{err:#}").contains("MARKER-PAGE"), "{err:#}");
    }

    #[test]
    fn bencode_that_describes_no_torrent_is_not_one() {
        assert!(
            checked(b"d5:errori1ee".to_vec())
                .unwrap_err()
                .is::<NotATorrent>()
        );
        assert!(
            checked(b"d4:info".to_vec())
                .unwrap_err()
                .is::<NotATorrent>()
        );
    }

    #[test]
    fn a_torrent_is_handed_back_untouched() {
        let torrent = b"d4:infod6:lengthi1e4:name1:a12:piece lengthi16384e6:pieces0:ee".to_vec();

        assert_eq!(checked(torrent.clone()).unwrap(), torrent);
    }

    #[test]
    fn a_link_that_is_not_a_web_address_is_refused() {
        assert!(route(&StubHost::new(), "file:///etc/passwd").is_err());
    }
}
