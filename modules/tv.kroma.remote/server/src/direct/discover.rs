//! Where a router describes itself, from what it answers to a search or
//! announces on its own: some routers answer no search at all and only announce
//! themselves every few minutes.

use std::time::Duration;

use kroma::host::lan::{self, LanReply};

pub(crate) const GATEWAYS: [&str; 2] = [
    "urn:schemas-upnp-org:device:InternetGatewayDevice:2",
    "urn:schemas-upnp-org:device:InternetGatewayDevice:1",
];
const SEARCH_WAIT: Duration = Duration::from_secs(2);

pub(crate) trait Neighbourhood: Send + Sync {
    fn heard(&self, target: &str) -> Result<Vec<LanReply>, String>;
    fn search(&self, target: &str) -> Result<Vec<LanReply>, String>;
    fn address(&self) -> Option<String>;
}

pub(crate) struct HostLan;

impl Neighbourhood for HostLan {
    fn heard(&self, target: &str) -> Result<Vec<LanReply>, String> {
        lan::heard(target)
    }

    fn search(&self, target: &str) -> Result<Vec<LanReply>, String> {
        lan::search(target, SEARCH_WAIT)
    }

    fn address(&self) -> Option<String> {
        lan::addresses().into_iter().next()
    }
}

fn location_of(reply: &LanReply) -> Option<String> {
    let location = reply
        .headers
        .iter()
        .find(|(name, _)| name == "location")
        .map(|(_, value)| value.trim())?;
    let host = super::address::host_of(location)?;
    (host == reply.source).then(|| location.to_string())
}

pub(crate) fn locations(replies: &[LanReply]) -> Vec<String> {
    let mut found: Vec<String> = Vec::new();
    for location in replies.iter().filter_map(location_of) {
        if !found.contains(&location) {
            found.push(location);
        }
    }
    found
}

pub(crate) fn heard_gateways(lan: &dyn Neighbourhood) -> Result<Vec<String>, String> {
    let mut replies = Vec::new();
    for target in GATEWAYS {
        replies.extend(lan.heard(target)?);
    }
    Ok(locations(&replies))
}

pub(crate) fn searched_gateways(lan: &dyn Neighbourhood) -> Result<Vec<String>, String> {
    lan.search(GATEWAYS[1]).map(|replies| locations(&replies))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn reply(source: &str, location: &str) -> LanReply {
        LanReply {
            source: source.into(),
            headers: vec![
                ("location".into(), location.into()),
                ("nt".into(), GATEWAYS[0].into()),
            ],
        }
    }

    const BOX: &str = "http://192.168.1.1:60000/9b31d406/gatedesc.xml";

    #[test]
    fn a_router_is_found_at_the_location_it_gave_on_its_own_address() {
        let replies = [reply("192.168.1.1", BOX), reply("192.168.1.1", BOX)];

        assert_eq!(locations(&replies), vec![BOX.to_string()]);
    }

    #[test]
    fn a_location_on_another_host_than_the_one_that_spoke_is_ignored() {
        let replies = [
            reply("192.168.1.7", BOX),
            reply("192.168.1.1", "http://203.0.113.7/desc.xml"),
            LanReply {
                source: "192.168.1.1".into(),
                headers: Vec::new(),
            },
        ];

        assert!(locations(&replies).is_empty());
    }

    #[test]
    fn without_a_host_to_ask_no_router_is_heard_and_no_address_is_known() {
        let heard = heard_gateways(&HostLan);
        let searched = searched_gateways(&HostLan);

        assert!(heard.is_err() && searched.is_err());
        assert_eq!(HostLan.address(), None);
    }
}
