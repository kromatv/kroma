use std::path::Path;

use anyhow::{bail, Context, Result};

use super::payload::Payload;
use super::Fetch;
use crate::address::web_target;
use crate::fake::{self, Received};
use crate::peer_key::PeerKey;
use crate::response::Response;

impl Fetch {
    pub(super) fn faked(
        &self,
        method: &'static str,
        url: &str,
        payload: Payload<'_>,
    ) -> Option<Result<Response>> {
        if self.socks5.is_some() {
            return None;
        }
        let answer = fake::serving(url)?;
        Some(self.received(method, url, payload).and_then(|received| {
            fake::ruled(self.purpose, method, url)?;
            self.reachable(url)?;
            self.trusts(url)?;
            Ok(answer(&received))
        }))
    }

    pub(super) fn faked_key(&self, url: &str) -> Option<Result<PeerKey>> {
        if self.socks5.is_some() {
            return None;
        }
        fake::serving(url)?;
        Some(fake::ruled(self.purpose, "GET", url).and_then(|()| {
            fake::key_shown(url).with_context(|| format!("{url} showed no certificate key"))
        }))
    }

    fn reachable(&self, url: &str) -> Result<()> {
        let local = web_target(url).is_none_or(|target| target.is_local());
        if self.public_only && local {
            bail!("{url} is not a public internet address");
        }
        Ok(())
    }

    fn trusts(&self, url: &str) -> Result<()> {
        let Some(pinned) = &self.pinned_key else {
            return Ok(());
        };
        if fake::key_shown(url).as_ref() != Some(pinned) {
            bail!("{url} does not show the pinned key");
        }
        Ok(())
    }

    #[cfg(not(target_family = "wasm"))]
    pub(super) fn faked_call(&self, call: &super::send::Call<'_>, url: &str) -> Option<Result<Response>> {
        let url = if call.method == "GET" {
            self.with_query(url)
        } else {
            url.to_string()
        };
        let answered = self.faked(call.method, &url, call.payload)?;
        Some(match call.output {
            Some(dest) => written_to(answered, dest),
            None => answered,
        })
    }

    fn received(&self, method: &'static str, url: &str, payload: Payload<'_>) -> Result<Received> {
        let (content_type, body) = payload.encode()?;
        let mut headers = self.headers.clone();
        if let Some(content_type) = content_type {
            headers.push(("content-type".to_string(), content_type));
        }
        Ok(Received {
            method,
            url: url.to_string(),
            headers,
            body,
        })
    }
}

pub(super) fn written_to(answered: Result<Response>, dest: &Path) -> Result<Response> {
    let mut response = answered?;
    std::fs::write(dest, &response.body).with_context(|| format!("write {}", dest.display()))?;
    response.body.clear();
    Ok(response)
}
