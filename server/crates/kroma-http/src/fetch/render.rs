//! A [`Fetch`]'s options, spelled as the curl config it hands over on stdin.

use std::path::Path;

use crate::config::{header_line, option_line};
use crate::egress::Gateway;
use crate::multipart::{part_line, FormPart};

use super::Fetch;

pub(super) fn proxy_lines(proxy: &str) -> String {
    // ipv4: the only SOCKS proxy (a WireGuard bridge) is IPv4-only, and a
    // dual-stack host can otherwise resolve to an AAAA the tunnel can't route.
    let mut lines = String::from("ipv4\n");
    lines.push_str(&option_line("socks5-hostname", proxy));
    // An empty list overrides `NO_PROXY`, which would send its hosts around the
    // tunnel.
    lines.push_str(&option_line("noproxy", ""));
    lines
}

pub(super) fn body_line(file: &Path) -> String {
    option_line("data-binary", &format!("@{}", file.display()))
}

pub(super) fn gateway_lines(gateway: &Gateway, username: &str) -> String {
    let mut lines = proxy_lines(&gateway.address);
    lines.push_str(&option_line(
        "proxy-user",
        &format!("{username}:{}", gateway.credential),
    ));
    lines
}

impl Fetch {
    pub(super) fn put_json_config(&self, url: &str, body: &Path) -> String {
        let mut config = self.base_config();
        config.push_str(&option_line("request", "PUT"));
        config.push_str(&header_line("content-type", "application/json"));
        config.push_str(&body_line(body));
        config.push_str(&option_line("url", url));
        config
    }

    pub(super) fn delete_config(&self, url: &str) -> String {
        let mut config = self.base_config();
        config.push_str(&option_line("request", "DELETE"));
        config.push_str(&option_line("url", url));
        config
    }

    pub(super) fn form_config(&self, url: &str, fields: &[(&str, &str)]) -> String {
        let mut config = self.base_config();
        // Only with no fields: a data line is what makes curl POST, and naming
        // the method outright would also make it re-POST to a redirect instead
        // of following with GET, which an indexer's HTML login form expects.
        if fields.is_empty() {
            config.push_str(&option_line("request", "POST"));
            config.push_str(&option_line("data", ""));
        }
        for (k, v) in fields {
            config.push_str(&option_line("data-urlencode", &format!("{k}={v}")));
        }
        config.push_str(&option_line("url", url));
        config
    }

    pub(super) fn multipart_config(&self, url: &str, parts: &[(&str, FormPart<'_>)]) -> String {
        let mut config = self.base_config();
        for (name, part) in parts {
            config.push_str(&part_line(name, *part));
        }
        config.push_str(&option_line("url", url));
        config
    }

    fn trust_lines(&self) -> String {
        self.pinned_key.as_ref().map_or_else(String::new, |key| {
            let mut lines = String::from("insecure\n");
            lines.push_str(&option_line("pinnedpubkey", key.as_str()));
            lines
        })
    }

    pub(super) fn base_config(&self) -> String {
        // location: indexer download links commonly redirect. No fail: we surface
        // the status ourselves so error bodies (and 409 handshakes) stay readable.
        // proto: a URL from an indexer or a catalog must not reach `file://`.
        let protocols = if self.https_only {
            "=https"
        } else {
            "=http,https"
        };
        let mut config = String::from("silent\nshow-error\ngloboff\n");
        config.push_str(&option_line("proto", protocols));
        config.push_str(&option_line("proto-redir", protocols));
        config.push_str(&self.limit_lines());
        config.push_str(&self.identity_lines());
        config
    }

    fn limit_lines(&self) -> String {
        let mut lines = String::new();
        if self.follow_redirects {
            lines.push_str("location\n");
        }
        if let Some(hops) = self.max_redirects {
            lines.push_str(&option_line("max-redirs", &hops.to_string()));
        }
        lines.push_str(&self.trust_lines());
        lines.push_str(&option_line("max-time", &self.max_time_secs.to_string()));
        if let Some(bytes) = self.max_bytes {
            lines.push_str(&option_line("max-filesize", &bytes.to_string()));
        }
        if self.http2 {
            lines.push_str("http2\n");
        }
        lines
    }

    fn identity_lines(&self) -> String {
        let mut lines = String::new();
        if let Some((user, password)) = &self.digest {
            lines.push_str("digest\n");
            lines.push_str(&option_line("user", &format!("{user}:{password}")));
        }
        if let Some(jar) = &self.cookie_jar {
            let jar = jar.to_string_lossy();
            lines.push_str(&option_line("cookie-jar", &jar));
            lines.push_str(&option_line("cookie", &jar));
        }
        for (k, v) in &self.headers {
            lines.push_str(&header_line(k, v));
        }
        lines
    }
}
