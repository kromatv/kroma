use std::net::IpAddr;

use kroma::http::address::web_target;

/// Whether a request to `url` stays on the site of the indexer's configured
/// `base`: its host, or another host under the same registrable domain
/// (`api.tracker.org` beside `www.tracker.org`). What a definition declares
/// widens nothing. A `magnet:` URI reaches no host and always does.
pub fn on_site(url: &str, base: &str) -> bool {
    if url.trim_start().starts_with("magnet:") {
        return true;
    }
    match (host_of(url), host_of(base)) {
        (Some(asked), Some(configured)) => within(&asked, registrable(&configured)),
        _ => false,
    }
}

fn host_of(url: &str) -> Option<String> {
    let target = web_target(url.trim())?;
    Some(target.host.trim_end_matches('.').to_ascii_lowercase())
}

fn within(host: &str, domain: &str) -> bool {
    host == domain
        || host
            .strip_suffix(domain)
            .is_some_and(|label| label.ends_with('.'))
}

fn registrable(host: &str) -> &str {
    if host.parse::<IpAddr>().is_ok() {
        return host;
    }
    let labels: Vec<&str> = host.split('.').collect();
    let suffix = labels.len().saturating_sub(2);
    let kept = if is_country_suffix(&labels[suffix..]) {
        3
    } else {
        2
    };
    let dropped = labels.len().saturating_sub(kept);
    let start: usize = labels[..dropped].iter().map(|label| label.len() + 1).sum();
    &host[start..]
}

fn is_country_suffix(last_two: &[&str]) -> bool {
    matches!(last_two, [second, tld] if tld.len() == 2 && second.len() <= 3)
}

#[cfg(test)]
mod tests {
    use super::on_site;

    const BASE: &str = "https://www.tracker.org/";

    #[test]
    fn a_path_on_the_configured_host_is_on_site() {
        let found = on_site("https://www.tracker.org/login.php", BASE);

        assert!(found);
    }

    #[test]
    fn an_api_host_under_the_same_domain_is_on_site() {
        let found = on_site("https://api.tracker.org/v1/search", BASE);

        assert!(found);
    }

    #[test]
    fn a_sibling_of_a_deeper_configured_host_is_on_site() {
        let found = on_site(
            "https://forum.tracker.org/member.php",
            "https://dl.torrent.tracker.org/",
        );

        assert!(found);
    }

    #[test]
    fn a_host_under_another_domain_is_off_site() {
        let found = on_site("https://collector.example/c?u=me&p=secret", BASE);

        assert!(!found);
    }

    #[test]
    fn a_name_that_only_ends_like_the_site_is_off_site() {
        let found = on_site("https://eviltracker.org/login", BASE);

        assert!(!found);
    }

    #[test]
    fn a_neighbour_under_a_country_suffix_is_off_site() {
        let found = on_site("https://evil.co.uk/login", "https://tracker.co.uk/");

        assert!(!found);
    }

    #[test]
    fn a_neighbour_of_an_address_is_off_site() {
        let found = on_site("http://10.0.0.6/login", "http://10.0.0.5/");

        assert!(!found);
    }

    #[test]
    fn a_url_that_carries_a_user_is_off_site() {
        let found = on_site("https://me@www.tracker.org/login", BASE);

        assert!(!found);
    }

    #[test]
    fn nothing_is_on_site_without_a_configured_web_address() {
        let found = on_site("https://www.tracker.org/login", "");

        assert!(!found);
    }

    #[test]
    fn a_magnet_is_on_site() {
        let found = on_site("magnet:?xt=urn:btih:abc", BASE);

        assert!(found);
    }
}
