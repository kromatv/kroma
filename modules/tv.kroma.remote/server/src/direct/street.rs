//! The house's network as a test sets it up: a router, and what this machine
//! hears of it.

use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

use kroma::host::lan::LanReply;
use kroma::testing::FakeUpstream;

use super::address;
use super::discover::Neighbourhood;

pub(crate) const CLIENT: &str = "192.168.1.2";
const IGD: &str = "urn:schemas-upnp-org:device:InternetGatewayDevice:2";
const OLDEST_IGD: &str = "urn:schemas-upnp-org:device:InternetGatewayDevice:1";

#[derive(Default)]
pub(crate) struct Street {
    pub(crate) heard: Mutex<Vec<LanReply>>,
    pub(crate) answered: Vec<LanReply>,
    pub(crate) trouble: Option<String>,
    pub(crate) searches: AtomicUsize,
}

impl Street {
    pub(crate) fn announcing(gateway: &FakeUpstream) -> Self {
        let street = Self::default();
        street.announce(gateway);
        street
    }

    pub(crate) fn announce(&self, gateway: &FakeUpstream) {
        self.heard.lock().unwrap().push(notice(gateway));
    }
}

pub(crate) fn notice(gateway: &FakeUpstream) -> LanReply {
    let location = format!("{}/gatedesc.xml", gateway.url());
    LanReply {
        source: address::host_of(&location).unwrap().to_string(),
        headers: vec![("location".into(), location), ("nt".into(), IGD.into())],
    }
}

impl Neighbourhood for Street {
    fn heard(&self, target: &str) -> Result<Vec<LanReply>, String> {
        if let Some(trouble) = &self.trouble {
            return Err(trouble.clone());
        }
        Ok(if target == IGD {
            self.heard.lock().unwrap().clone()
        } else {
            Vec::new()
        })
    }

    fn search(&self, target: &str) -> Result<Vec<LanReply>, String> {
        self.searches.fetch_add(1, Ordering::SeqCst);
        Ok(if target == OLDEST_IGD {
            self.answered.clone()
        } else {
            Vec::new()
        })
    }

    fn address(&self) -> Option<String> {
        Some(CLIENT.into())
    }
}

pub(crate) const DESCRIPTION: &str = "<root><device><serviceList><service>\
<serviceType>urn:schemas-upnp-org:service:WANIPConnection:2</serviceType>\
<controlURL>/ctl</controlURL></service></serviceList></device></root>";

pub(crate) fn soap(body: &str) -> String {
    format!("<s:Envelope><s:Body>{body}</s:Body></s:Envelope>")
}

pub(crate) fn fault(code: u16, description: &str) -> String {
    soap(&format!(
        "<s:Fault><detail><UPnPError><errorCode>{code}</errorCode>\
<errorDescription>{description}</errorDescription></UPnPError></detail></s:Fault>"
    ))
}

pub(crate) fn gateway_answering(public: &'static str) -> FakeUpstream {
    FakeUpstream::local()
        .get("/gatedesc.xml", |_| DESCRIPTION)
        .post("/ctl", move |call| {
            let action = call.header("soapaction").unwrap_or_default();
            if action.ends_with("#GetExternalIPAddress\"") {
                return soap(&format!(
                    "<NewExternalIPAddress>{public}</NewExternalIPAddress>"
                ));
            }
            soap("<u:Done/>")
        })
}
