//! A router's port mapping service, found in its description and called over
//! plain HTTP on the house's network.

use kroma::http::Fetch;
use serde::{Deserialize, Serialize};

use super::address::resolve;
use super::soap::{Failure, answer, envelope};
use super::xml::{blocks, text_of};

const SERVICES: [&str; 3] = [
    "urn:schemas-upnp-org:service:WANIPConnection:2",
    "urn:schemas-upnp-org:service:WANIPConnection:1",
    "urn:schemas-upnp-org:service:WANPPPConnection:1",
];
const TIMEOUT_SECS: u32 = 5;
const MOST_BYTES: u64 = 64 * 1024;
const DESCRIPTION: &str = "KROMA";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub(crate) struct Router {
    pub(crate) control: String,
    pub(crate) service: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Mapping<'a> {
    pub(crate) outside: u16,
    pub(crate) inside: u16,
    pub(crate) client: &'a str,
    pub(crate) lease: u32,
}

fn fetch() -> Fetch {
    Fetch::new()
        .purpose("router")
        .no_redirects()
        .max_bytes(MOST_BYTES)
        .max_time(TIMEOUT_SECS)
}

pub(crate) fn read_description(location: &str, xml: &str) -> Option<Router> {
    let base = text_of(xml, "URLBase").unwrap_or_else(|| location.to_string());
    let services: Vec<(String, String)> = blocks(xml, "service")
        .into_iter()
        .filter_map(|block| {
            Some((
                text_of(block, "serviceType")?,
                text_of(block, "controlURL")?,
            ))
        })
        .collect();
    SERVICES.iter().find_map(|wanted| {
        let (service, control) = services.iter().find(|(service, _)| service == wanted)?;
        let control = resolve(location, &resolve(&base, control)?)?;
        Some(Router {
            control,
            service: service.clone(),
        })
    })
}

impl Router {
    pub(crate) fn described_at(location: &str) -> Result<Self, Failure> {
        let reply = fetch()
            .get(location)
            .map_err(|error| Failure::Unreachable(format!("{error:#}")))?;
        let xml = answer(reply.status, &reply.text())?;
        read_description(location, &xml)
            .ok_or_else(|| Failure::Unreachable("the router offers no port mapping".into()))
    }

    fn call(&self, action: &str, arguments: &[(&str, String)]) -> Result<String, Failure> {
        let body = envelope(&self.service, action, arguments);
        let reply = fetch()
            .header("SOAPAction", format!("\"{}#{action}\"", self.service))
            .post_bytes(
                &self.control,
                "text/xml; charset=\"utf-8\"",
                body.as_bytes(),
            )
            .map_err(|error| Failure::Unreachable(format!("{error:#}")))?;
        answer(reply.status, &reply.text())
    }

    pub(crate) fn open(&self, mapping: Mapping<'_>) -> Result<(), Failure> {
        self.call(
            "AddPortMapping",
            &[
                ("NewRemoteHost", String::new()),
                ("NewExternalPort", mapping.outside.to_string()),
                ("NewProtocol", "TCP".into()),
                ("NewInternalPort", mapping.inside.to_string()),
                ("NewInternalClient", mapping.client.to_string()),
                ("NewEnabled", "1".into()),
                ("NewPortMappingDescription", DESCRIPTION.into()),
                ("NewLeaseDuration", mapping.lease.to_string()),
            ],
        )
        .map(drop)
    }

    pub(crate) fn close(&self, port: u16) -> Result<(), Failure> {
        let arguments = [
            ("NewRemoteHost", String::new()),
            ("NewExternalPort", port.to_string()),
            ("NewProtocol", "TCP".into()),
        ];
        self.call("DeletePortMapping", &arguments).map(drop)
    }

    pub(crate) fn public_address(&self) -> Result<String, Failure> {
        let xml = self.call("GetExternalIPAddress", &[])?;
        text_of(&xml, "NewExternalIPAddress")
            .ok_or_else(|| Failure::Unreachable("the router gave no public address".into()))
    }
}

#[cfg(test)]
mod tests;
