//! One configured SABnzbd, and where its API answers. What it reports on the
//! `client` point is the contract's, in [`crate::torrents`].

/// One configured SABnzbd, as the caller sends it per call.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ClientDef {
    pub url: String,
    pub api_key: String,
}

/// The base the API hangs off, whatever the operator typed: a trailing slash, a
/// `/sabnzbd` url base, or a pasted `/api` all name the same server.
pub fn api_base(url: &str) -> String {
    let trimmed = url.trim().trim_end_matches('/');
    trimmed
        .strip_suffix("/api")
        .unwrap_or(trimmed)
        .trim_end_matches('/')
        .to_string()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_trailing_slash_is_dropped() {
        assert_eq!(api_base("http://nas:8080/"), "http://nas:8080");
    }

    #[test]
    fn a_url_base_is_kept() {
        assert_eq!(api_base("http://nas:8080/sabnzbd/"), "http://nas:8080/sabnzbd");
    }

    #[test]
    fn a_pasted_api_path_is_dropped() {
        assert_eq!(api_base(" http://nas:8080/sabnzbd/api "), "http://nas:8080/sabnzbd");
    }
}
