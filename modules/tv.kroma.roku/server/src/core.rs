//! The core's HTTP API, called back with the channel's own bearer on the
//! core's web listener, the door every client uses: the module shapes what
//! the Roku shows, and the core decides what that account may see.

use anyhow::{Context, Result};
use serde_json::Value;

use kroma::http::Loopback;

use crate::lan;

#[derive(Clone)]
pub struct Core {
    base: String,
    bearer: String,
}

impl Core {
    pub fn on(named: Option<String>, bearer: String) -> Result<Self> {
        let named = named.context("KROMA_CORE_PORT not set")?;
        let port = lan::port_in(&named).context("KROMA_CORE_PORT is not a port")?;
        Ok(Self {
            base: format!("http://127.0.0.1:{port}"),
            bearer,
        })
    }

    pub async fn get(&self, path: &str) -> Result<Value> {
        let url = format!("{}/api{path}", self.base);
        let fetch = Loopback::new().header("Authorization", format!("Bearer {}", self.bearer));
        kroma::host::run_blocking(move || fetch.get_json::<Value>(&url))
            .await
            .context("core call")?
    }

    pub async fn get_or_null(&self, path: &str) -> Value {
        self.get(path).await.unwrap_or(Value::Null)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_core_is_reached_on_the_port_the_server_names_and_never_on_a_guess() {
        let base = |named: Option<&str>| {
            let core = Core::on(named.map(str::to_string), "channel".into());
            core.map(|core| core.base).map_err(|why| why.to_string())
        };

        assert_eq!(base(Some("4040")).unwrap(), "http://127.0.0.1:4040");
        assert_eq!(base(None).unwrap_err(), "KROMA_CORE_PORT not set");
        assert_eq!(base(Some("web")).unwrap_err(), "KROMA_CORE_PORT is not a port");
    }
}
