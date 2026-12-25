//! NZBGet JSON-RPC connector (`/jsonrpc`, HTTP basic auth), serving the
//! `download-client` point for Usenet.

use anyhow::{anyhow, bail, Result};
use serde_json::json;

use torrents::{AddArgs, Client, Removal, Status};

mod jobs;
mod port;
mod rpc;

/// The `tv.kroma.torrents` contract, whose `client` point this module answers.
pub mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

#[cfg(all(test, not(target_family = "wasm")))]
mod fake_nzbget;
#[cfg(all(test, not(target_family = "wasm")))]
mod it_download_client;
#[cfg(all(test, not(target_family = "wasm")))]
mod it_queue;

pub const PROTOCOL: &str = "usenet";

pub struct NzbGet {
    url: String,
    username: String,
    password: String,
}

impl NzbGet {
    pub fn new(client: &Client) -> Self {
        let base = client.url.trim_end_matches('/');
        let url = if base.ends_with("/jsonrpc") {
            base.to_string()
        } else {
            format!("{base}/jsonrpc")
        };
        Self {
            url,
            username: client.username.clone(),
            password: client.password.clone(),
        }
    }

    pub fn test(&self) -> Result<String> {
        let version: String = self.rpc("version", json!([]))?;
        Ok(format!("NZBGet {version}"))
    }

    pub fn add(&self, args: &AddArgs) -> Result<String> {
        if args.protocol != PROTOCOL {
            let got = if args.protocol.is_empty() {
                "torrent"
            } else {
                &args.protocol
            };
            bail!("NZBGet downloads usenet releases only, not {got}");
        }
        let url = &args.magnet_or_url;
        if !url.starts_with("http://") && !url.starts_with("https://") {
            bail!("NZBGet fetches an http(s) link, not {url}");
        }
        let filename = if args.name.is_empty() {
            String::new()
        } else {
            format!("{}.nzb", args.name.replace(['/', '\\'], "_"))
        };
        let id: i64 = self.rpc(
            "append",
            json!([
                filename, url, args.label, 0, false, false, "", 0, "FORCE", false
            ]),
        )?;
        if id <= 0 {
            bail!("NZBGet refused the release (append returned {id})");
        }
        Ok(id.to_string())
    }

    pub fn status(&self, client_ref: &str) -> Result<Option<Status>> {
        let Ok(id) = client_ref.parse::<i64>() else {
            return Ok(None);
        };
        let groups: Vec<jobs::Group> = self.rpc("listgroups", json!([0]))?;
        if let Some(group) = groups.into_iter().find(|g| g.id == id) {
            let rate = if group.is_downloading() {
                self.rpc::<jobs::ServerStatus>("status", json!([]))?
                    .download_rate()
            } else {
                0
            };
            return Ok(Some(group.into_status(rate)));
        }
        let history: Vec<jobs::HistoryItem> = self.rpc("history", json!([false]))?;
        Ok(history
            .into_iter()
            .find(|h| h.id == id)
            .map(jobs::HistoryItem::into_status))
    }

    pub fn pause(&self, client_ref: &str) -> Result<()> {
        self.edit_accepted("GroupPause", client_ref)
    }

    pub fn resume(&self, client_ref: &str) -> Result<()> {
        self.edit_accepted("GroupResume", client_ref)
    }

    pub fn remove(&self, removal: &Removal) -> Result<()> {
        let (queue, history) = if removal.delete_data {
            ("GroupFinalDelete", "HistoryFinalDelete")
        } else {
            ("GroupDelete", "HistoryDelete")
        };
        self.edit(queue, &removal.client_ref)?;
        self.edit(history, &removal.client_ref)?;
        Ok(())
    }

    fn edit_accepted(&self, command: &str, client_ref: &str) -> Result<()> {
        if self.edit(command, client_ref)? {
            Ok(())
        } else {
            bail!("NZBGet did not accept {command} for {client_ref}")
        }
    }

    fn edit(&self, command: &str, client_ref: &str) -> Result<bool> {
        let id: i64 = client_ref
            .parse()
            .map_err(|_| anyhow!("{client_ref:?} is not an NZBGet id"))?;
        self.rpc::<bool>("editqueue", json!([command, "", [id]]))
    }
}

/// The NZBGet engine: no lifecycle and no routes of its own, only the
/// `client` point the download module resolves when it needs an engine.
pub struct NzbGetModule;

impl kroma::Module for NzbGetModule {
    fn points(&self) -> kroma::Router {
        torrents::client::provide(port::ClientPoint)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url_of(url: &str) -> String {
        NzbGet::new(&Client {
            url: url.into(),
            ..Client::default()
        })
        .url
    }

    #[test]
    fn the_rpc_path_is_appended_once_with_or_without_a_trailing_slash() {
        assert_eq!(url_of("http://nas:6789"), "http://nas:6789/jsonrpc");
        assert_eq!(url_of("http://nas:6789/"), "http://nas:6789/jsonrpc");
        assert_eq!(url_of("http://nas:6789/jsonrpc"), "http://nas:6789/jsonrpc");
        assert_eq!(url_of("http://nas:6789/jsonrpc/"), "http://nas:6789/jsonrpc");
    }
}
