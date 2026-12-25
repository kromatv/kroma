//! The network layer: a per-indexer [`Session`] that fetches through `kroma-http`,
//! keeping a cookie jar, driving the login flow, and optionally routing through
//! the VPN or a FlareSolverr instance.

use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::Duration;

use anyhow::{bail, Context as _, Result};
use kroma::db::Pool;

use crate::context::Context;
use crate::definition::{Definition, TextEncoding};
use crate::filters::url_encode;
use crate::{engine, template, IndexerConfig};

use pace::Pace;

mod download;
mod login;
mod pace;
mod response;
mod search;

// A desktop-browser User-Agent: many trackers 403 the default curl UA.
const USER_AGENT: &str =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const MAX_TIME_SECS: u32 = 45;

const FORM: &str = "application/x-www-form-urlencoded";

// How long a tracker that answered 429 is left alone for.
const RATE_LIMIT_COOLDOWN: Duration = Duration::from_secs(60);

/// A live connection to one configured indexer.
pub struct Session {
    def: Definition,
    cfg: IndexerConfig,
    cookie_jar: PathBuf,
    socks5: Option<String>,
    flaresolverr: Option<String>,
    pace: Pace,
    state: Mutex<SessionState>,
}

#[derive(Default)]
struct SessionState {
    cookie_header: Option<String>,
    logged_in: bool,
}

impl Session {
    /// `store` is this module's own database, where the tracker's pacing lives:
    /// every instance of this module asks the same tracker.
    pub fn new(
        store: Pool,
        data_dir: &Path,
        indexer_id: &str,
        def: Definition,
        cfg: IndexerConfig,
        socks5: Option<String>,
        flaresolverr: Option<String>,
    ) -> Self {
        let cookie_jar = cookie_jar_path(data_dir, indexer_id);
        Session {
            def,
            cfg,
            cookie_jar,
            socks5,
            flaresolverr,
            pace: Pace::new(store, indexer_id),
            state: Mutex::new(SessionState::default()),
        }
    }

    fn ctx(&self) -> Context {
        Context::with_config(&self.def, &self.cfg)
    }

    // Base and path may both carry `{{ .Config.apiurl }}`, so each must be
    // rendered before joining, or an unrendered path reaches curl verbatim.
    fn render(&self, s: &str) -> String {
        template::render(s, &self.ctx())
    }

    fn rendered_base(&self) -> String {
        self.render(&self.cfg.base_url)
    }

    fn url_for(&self, path: &str) -> Result<String> {
        self.own_site_url(&self.render(path), "the definition sends this request")
    }

    fn own_site_url(&self, path: &str, asked: &str) -> Result<String> {
        let base = self.rendered_base();
        let url = engine::join_url(&base, path);
        if !engine::on_site(&url, &base) {
            bail!("{asked} off the indexer's own site");
        }
        Ok(url)
    }

    fn cookieless_fetch(&self) -> kroma::http::Fetch {
        let f = kroma::http::Fetch::new()
            .purpose("indexer")
            .max_time(MAX_TIME_SECS)
            .header("User-Agent", USER_AGENT);
        match &self.socks5 {
            Some(proxy) => f.socks5(proxy.clone()),
            None => f,
        }
    }

    fn base_fetch(&self) -> kroma::http::Fetch {
        let f = self.cookieless_fetch().cookie_jar(&self.cookie_jar);
        match self.state.lock().unwrap().cookie_header.clone() {
            Some(cookie) => f.header("Cookie", cookie),
            None => f,
        }
    }

    fn fetch_for(&self, url: &str) -> kroma::http::Fetch {
        if engine::on_site(url, &self.rendered_base()) {
            return self.base_fetch();
        }
        self.cookieless_fetch()
    }

    fn throttle(&self) -> Result<()> {
        let delay = self.def.request_delay.map(Duration::try_from_secs_f64);
        let Some(Ok(delay)) = delay else {
            return Ok(());
        };
        let wait = self.pace.reserve(delay).context("reserve a request slot")?;
        if !wait.is_zero() {
            std::thread::sleep(wait);
        }
        Ok(())
    }

    fn get_text(&self, url: &str, query: &[(String, String)]) -> Result<String> {
        let asked = append_query(url, query, self.def.encoding);
        if self.flaresolverr.is_some() {
            return self.flaresolverr_fetch("request.get", &asked, None);
        }
        self.throttle()?;
        let resp = self
            .fetch_for(url)
            .get(&asked)
            .with_context(|| format!("GET {url}"))?;
        Ok(self.def.encoding.decode(&resp.body))
    }

    fn post_form_text(&self, url: &str, fields: &[(String, String)]) -> Result<String> {
        if self.flaresolverr.is_some() {
            // Cloudflare-fronted POST logins/searches must go through FlareSolverr
            // too, or they get the challenge page back. It reads `postData` as
            // UTF-8 and fills the form of its own page with it.
            let form = form_encode(fields, TextEncoding::default());
            return self.flaresolverr_fetch("request.post", url, Some(form));
        }
        self.throttle()?;
        let form = form_encode(fields, self.def.encoding);
        let resp = self
            .fetch_for(url)
            .post_bytes(url, FORM, form.as_bytes())
            .with_context(|| format!("POST {url}"))?;
        Ok(self.def.encoding.decode(&resp.body))
    }

    /// Fetch a `.torrent` file's bytes through the session, its cookies applied
    /// only when the link is on the indexer's own site, so private-tracker links
    /// resolve. Fails on a non-2xx or a clearly-HTML body.
    pub fn fetch_torrent(&self, url: &str) -> Result<Vec<u8>> {
        self.throttle()?;
        let resp = self
            .fetch_for(url)
            .purpose("torrent-file")
            .get(url)?
            .ensure_ok()?;
        let body = resp.body;
        if body.trim_ascii_start().starts_with(b"<") {
            bail!("expected a .torrent, got an HTML page (login/session issue?)");
        }
        Ok(body)
    }

    fn flaresolverr_fetch(
        &self,
        cmd: &str,
        url: &str,
        post_data: Option<String>,
    ) -> Result<String> {
        let base = self.flaresolverr.as_ref().unwrap().trim_end_matches('/');
        self.throttle()?;
        let body = flaresolverr_body(cmd, url, post_data);
        let resp: serde_json::Value = self
            .base_fetch()
            .purpose("flaresolverr")
            .post_json(&format!("{base}/v1"), &body)?
            .ensure_ok()?
            .json()?;
        resp.get("solution")
            .and_then(|s| s.get("response"))
            .and_then(|r| r.as_str())
            .map(str::to_string)
            .ok_or_else(|| anyhow::anyhow!("FlareSolverr returned no solution.response"))
    }
    // A tracker that answered "too many requests" means it, and the definition's
    // own request delay is about spacing, not about serving a penalty.
    fn hold_off(&self, wait: Duration) {
        if let Err(error) = self.pace.hold_off(wait) {
            tracing::warn!(indexer = %self.def.name, error = %format!("{error:#}"), "the hold-off was not recorded");
        }
    }

    /// Forget that this session logged in, so the next search does it again.
    /// Called when a response says the credentials or the session are no good.
    pub fn invalidate_login(&self) {
        self.state.lock().unwrap().logged_in = false;
    }

    /// Server title (definition name) + reachability, for the admin test button.
    pub fn test(&self) -> Result<String> {
        self.ensure_login()?;
        Ok(self.def.name.clone())
    }
}

// One jar per indexer id so two configs never share a session.
fn cookie_jar_path(data_dir: &Path, indexer_id: &str) -> PathBuf {
    let safe: String = indexer_id
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '_' })
        .collect();
    data_dir.join("indexers").join(format!("{safe}.cookies"))
}

// The FlareSolverr `/v1` request body (`postData` set only for `request.post`).
fn flaresolverr_body(cmd: &str, url: &str, post_data: Option<String>) -> serde_json::Value {
    let mut body = serde_json::json!({ "cmd": cmd, "url": url, "maxTimeout": 60000 });
    if let Some(pd) = post_data {
        body["postData"] = serde_json::Value::String(pd);
    }
    body
}

fn append_query(url: &str, query: &[(String, String)], encoding: TextEncoding) -> String {
    if query.is_empty() {
        return url.to_string();
    }
    let sep = if url.contains('?') { '&' } else { '?' };
    format!("{url}{sep}{}", form_encode(query, encoding))
}

fn form_encode(fields: &[(String, String)], encoding: TextEncoding) -> String {
    fields
        .iter()
        .map(|(k, v)| format!("{}={}", url_encode(k, encoding), url_encode(v, encoding)))
        .collect::<Vec<_>>()
        .join("&")
}

#[cfg(test)]
mod tests;
