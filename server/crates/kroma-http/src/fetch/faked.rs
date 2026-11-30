use std::path::Path;

use anyhow::{Context, Result};

use super::payload::Payload;
use super::Fetch;
use crate::fake::{self, Received};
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
            fake::answer(self.purpose, &answer, &received)
        }))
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
