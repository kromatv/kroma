//! A Google Cast TV, told from the phone or the browser that cast a title to
//! it: both read the title with the same ticket, and are two players.

use axum::http::{header, HeaderMap};

#[cfg(test)]
mod it_follows;
mod watching;

pub use watching::Watching;

const USER_AGENT_TOKEN: &str = "CrKey";

/// Whether a Google Cast TV is asking. Every one of them says `CrKey` in its
/// user agent, an Android TV included
/// (<https://developers.google.com/cast/docs/android_tv_receiver/debugging>).
pub fn is_asking(headers: &HeaderMap) -> bool {
    headers
        .get(header::USER_AGENT)
        .and_then(|agent| agent.to_str().ok())
        .is_some_and(|agent| agent.contains(USER_AGENT_TOKEN))
}

#[cfg(test)]
mod tests {
    use super::*;

    const CHROMECAST: &str = "Mozilla/5.0 (X11; Linux armv7l) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36 CrKey/1.56.500000";
    const PHONE: &str = "AppleCoreMedia/1.0.0.22A3354 (iPhone; U; CPU OS 18_0 like Mac OS X)";

    fn from(agent: &str) -> HeaderMap {
        let agent = agent.parse().expect("a header value");
        HeaderMap::from_iter([(header::USER_AGENT, agent)])
    }

    #[test]
    fn a_google_cast_tv_is_known_by_its_user_agent() {
        assert!(is_asking(&from(CHROMECAST)));
        assert!(!is_asking(&from(PHONE)));
        assert!(!is_asking(&HeaderMap::new()));
    }
}
