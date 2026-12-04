//! The key a server's certificate carries, spelled the way curl pins it.

use std::fmt;
use std::str::FromStr;

use anyhow::{Result, bail};
use serde::{Deserialize, Serialize};

const PREFIX: &str = "sha256//";
const DIGEST_LEN: usize = 44;

/// The public key a server's certificate carries: `sha256//` and the base64
/// SHA-256 of its SubjectPublicKeyInfo, the form curl pins. Read it with
/// [`crate::Fetch::peer_key`] and trust it with [`crate::Fetch::pin_key`].
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String", into = "String")]
pub struct PeerKey(String);

impl PeerKey {
    pub fn as_str(&self) -> &str {
        &self.0
    }

    #[cfg(not(target_family = "wasm"))]
    pub(crate) fn placeholder() -> Self {
        Self(format!("{PREFIX}{}=", "A".repeat(DIGEST_LEN - 1)))
    }
}

fn is_digest(text: &str) -> bool {
    let Some(body) = text.strip_suffix('=') else {
        return false;
    };
    text.len() == DIGEST_LEN
        && body
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'+' || byte == b'/')
}

impl FromStr for PeerKey {
    type Err = anyhow::Error;

    fn from_str(text: &str) -> Result<Self> {
        match text.strip_prefix(PREFIX) {
            Some(digest) if is_digest(digest) => Ok(Self(text.to_string())),
            _ => bail!("{text:?} is not a sha256// public key hash"),
        }
    }
}

impl TryFrom<String> for PeerKey {
    type Error = anyhow::Error;

    fn try_from(text: String) -> Result<Self> {
        text.parse()
    }
}

impl From<PeerKey> for String {
    fn from(key: PeerKey) -> Self {
        key.0
    }
}

impl fmt::Display for PeerKey {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const KEY: &str = "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM=";

    #[test]
    fn a_sha256_hash_in_curl_form_is_a_key() {
        let key: PeerKey = KEY.parse().unwrap();

        assert_eq!(key.as_str(), KEY);
        assert_eq!(key.to_string(), KEY);
    }

    #[test]
    fn anything_else_is_refused() {
        for text in [
            "",
            "sha256//",
            "v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM=",
            "sha1//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM=",
            "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM",
            "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5Zt==",
            "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM=;sha256//x",
            "sha256//v9+tjcU0ZK9Vo8ZRE\nsaGP9SwbxljqP6PDDJ8Ss5ZtM=",
        ] {
            assert!(text.parse::<PeerKey>().is_err(), "{text:?}");
        }
    }

    #[test]
    fn a_key_is_stored_as_its_text_and_checked_when_read_back() {
        let key: PeerKey = KEY.parse().unwrap();

        let stored = serde_json::to_string(&key).unwrap();

        assert_eq!(stored, format!("\"{KEY}\""));
        assert_eq!(serde_json::from_str::<PeerKey>(&stored).unwrap(), key);
        assert!(serde_json::from_str::<PeerKey>("\"sha256//nope\"").is_err());
    }

    #[test]
    fn the_placeholder_is_a_key_no_server_shows() {
        assert!(PeerKey::placeholder().as_str().parse::<PeerKey>().is_ok());
    }
}
