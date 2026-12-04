//! The calls that trust a device by the key its certificate carries, linked only
//! into a module built with the `peer-keys` feature.

use anyhow::{Result, anyhow};
use kroma_http::{GuestCall, GuestKeys, Response};

use super::kroma::module::net;
use super::{request_of, response_of};

fn fetch_pinned(call: &GuestCall) -> Result<Response> {
    let key = call
        .pinned_key
        .as_deref()
        .ok_or_else(|| anyhow!("this call pins no key"))?;
    net::fetch_pinned(&request_of(call), key)
        .map(response_of)
        .map_err(|reason| anyhow!(reason))
}

fn read_key(call: &GuestCall) -> Result<String> {
    net::peer_key(&request_of(call)).map_err(|reason| anyhow!(reason))
}

pub(super) const THROUGH_THE_HOST: GuestKeys = GuestKeys {
    fetch: fetch_pinned,
    read: read_key,
};
