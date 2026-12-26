//! The core's HTTP API, called back with the channel's own bearer on the
//! core's web listener, the door every client uses: the module shapes what
//! the Roku shows, and the core decides what that account may see.

use anyhow::{Context, Result};
use kroma::axum::http::StatusCode;
use kroma::axum::response::Response;
use kroma::host::json_error;
use kroma::http::Loopback;
use serde_json::Value;

#[derive(Clone)]
pub struct Core {
    base: String,
    bearer: String,
}

impl Core {
    pub fn on(port: Option<u16>, bearer: String) -> Result<Self, Response> {
        let unnamed = "KROMA_CORE_PORT names no port";
        let port = port.ok_or_else(|| json_error(StatusCode::INTERNAL_SERVER_ERROR, unnamed))?;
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
        let named = Core::on(Some(4040), "channel".into()).map(|core| core.base);
        let unnamed = Core::on(None, "channel".into()).map(|core| core.base);

        assert_eq!(named.unwrap(), "http://127.0.0.1:4040");
        assert!(unnamed.is_err());
    }
}
