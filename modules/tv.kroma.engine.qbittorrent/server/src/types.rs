//! What the engine derives from a call: a magnet's hash, and the cookie jar
//! one configured qBittorrent's session lives in.

use std::path::{Path, PathBuf};

use crate::torrents::Client;

/// The info hash out of a magnet URI, when it carries one. qBittorrent's add
/// endpoint answers with no hash, so a magnet's own is the download's ref.
pub fn magnet_info_hash(uri: &str) -> Option<String> {
    let lower = uri.to_ascii_lowercase();
    let idx = lower.find("xt=urn:btih:")?;
    let hash: String = lower[idx + "xt=urn:btih:".len()..]
        .chars()
        .take_while(char::is_ascii_alphanumeric)
        .collect();
    // 40-char hex (v1) or 32-char base32.
    (hash.len() == 40 || hash.len() == 32).then_some(hash)
}

/// The cookie jar for one endpoint: keyed by URL and user, so re-pointing a
/// client or changing its account starts a fresh session.
pub fn cookie_jar_path(state_dir: &Path, client: &Client) -> PathBuf {
    let mut tag: u64 = 0xcbf2_9ce4_8422_2325;
    for b in format!("{}|{}", client.url, client.username).bytes() {
        tag ^= u64::from(b);
        tag = tag.wrapping_mul(0x1000_0000_01b3);
    }
    state_dir.join(format!("qbit-{tag:016x}.cookies"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_magnet_yields_its_hash_in_lowercase_hex() {
        let uri = "MAGNET:?XT=URN:BTIH:0123456789ABCDEF0123456789ABCDEF01234567";

        assert_eq!(
            magnet_info_hash(uri).as_deref(),
            Some("0123456789abcdef0123456789abcdef01234567")
        );
    }

    #[test]
    fn a_base32_hash_is_taken_too() {
        let uri = "magnet:?xt=urn:btih:abcdefghijklmnopqrstuvwxyz234567";

        assert_eq!(
            magnet_info_hash(uri).as_deref(),
            Some("abcdefghijklmnopqrstuvwxyz234567")
        );
    }

    #[test]
    fn anything_that_is_not_a_hash_is_none() {
        assert_eq!(magnet_info_hash("magnet:?dn=nothing"), None);
        assert_eq!(magnet_info_hash(""), None);
        assert_eq!(magnet_info_hash("magnet:?xt=urn:btih:deadbeef"), None);
    }

    // The jar has to follow the account, or a password change would replay a dead
    // session forever.
    #[test]
    fn the_jar_follows_the_url_and_the_account() {
        let dir = Path::new("/state");
        let a = Client {
            url: "http://nas:8080".into(),
            username: "ana".into(),
            ..Default::default()
        };
        let b = Client {
            username: "bo".into(),
            ..a.clone()
        };
        let c = Client {
            url: "http://other:8080".into(),
            ..a.clone()
        };

        assert_eq!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &a.clone()));
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &b));
        assert_ne!(cookie_jar_path(dir, &a), cookie_jar_path(dir, &c));
    }
}
