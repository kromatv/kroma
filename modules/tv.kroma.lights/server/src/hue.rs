//! A Hue bridge's local API: reached at its address, from the server or through
//! a television, and trusted by the key its certificate showed when it was
//! paired, since no public authority signs it.

use kroma::http::PeerKey;
use kroma::prelude::*;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use crate::reach::{Call, Reach, Reply};

pub const HUE: &str = "hue";
const LINK_BUTTON_NOT_PRESSED: u16 = 101;

#[derive(Debug, Clone, Deserialize)]
pub struct Link {
    pub origin: String,
    pub peer_key: PeerKey,
    pub app_key: String,
    pub television: Option<String>,
}

#[derive(Debug)]
pub struct Pairing {
    pub id: String,
    pub name: String,
    pub link: Link,
}

#[kroma::dto]
pub struct HueGroup {
    id: String,
    name: String,
    scenes: Vec<HueScene>,
}

#[kroma::dto]
pub struct HueScene {
    id: String,
    name: String,
}

#[derive(Deserialize)]
struct Config {
    name: String,
    bridgeid: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum Registered {
    Success {
        username: String,
    },
    Error {
        #[serde(rename = "type")]
        kind: u16,
    },
}

#[derive(Deserialize)]
struct Listed<T> {
    data: Vec<T>,
}

#[derive(Deserialize)]
struct Named {
    name: String,
}

#[derive(Deserialize)]
struct Reference {
    rid: String,
    rtype: String,
}

#[derive(Deserialize)]
struct Grouping {
    id: String,
    metadata: Named,
    services: Vec<Reference>,
}

#[derive(Deserialize)]
struct Staged {
    id: String,
    metadata: Named,
    group: Reference,
}

pub fn pair(reach: &Reach, origin: &str) -> Result<Pairing> {
    let shown = reach
        .send(&Call::get(format!("{origin}/api/0/config")))?
        .ok()?;
    let config: Config = shown.json()?;
    let app_key = register(reach, origin, &shown.key)?;
    Ok(Pairing {
        id: config.bridgeid.to_ascii_lowercase(),
        name: config.name,
        link: Link {
            origin: origin.to_string(),
            peer_key: shown.key,
            app_key,
            television: None,
        },
    })
}

fn register(reach: &Reach, origin: &str, key: &PeerKey) -> Result<String> {
    let asked = Call {
        method: "POST",
        body: Some(json!({ "devicetype": "kroma#server" })),
        key: Some(key),
        ..Call::get(format!("{origin}/api"))
    };
    let answer: Vec<Registered> = reach.send(&asked)?.ok()?.json()?;
    match answer.into_iter().next() {
        Some(Registered::Success { username }) => Ok(username),
        Some(Registered::Error {
            kind: LINK_BUTTON_NOT_PRESSED,
        }) => Err(Error::new(StatusCode::CONFLICT, "lights.pressLinkButton")),
        _ => Err(Error::new(StatusCode::BAD_GATEWAY, "lights.notABridge")),
    }
}

pub struct Lights<'a> {
    link: &'a Link,
    reach: &'a Reach,
}

impl Link {
    pub fn through<'a>(&'a self, reach: &'a Reach) -> Lights<'a> {
        Lights { link: self, reach }
    }
}

impl Lights<'_> {
    fn call(&self, method: &'static str, resource: &str, body: Option<Value>) -> Result<Reply> {
        let call = Call {
            method,
            url: format!("{}/clip/v2/resource/{resource}", self.link.origin),
            body,
            key: Some(&self.link.peer_key),
            app_key: Some(&self.link.app_key),
        };
        self.reach.send(&call)?.ok()
    }

    fn read<T: DeserializeOwned>(&self, resource: &str) -> Result<Vec<T>> {
        let listed: Listed<T> = self.call("GET", resource, None)?.json()?;
        Ok(listed.data)
    }

    fn put(&self, resource: &str, body: Value) -> Result {
        self.call("PUT", resource, Some(body))?;
        Ok(())
    }

    /// The bridge's rooms and zones, each with the scenes made for it.
    pub fn groups(&self) -> Result<Vec<HueGroup>> {
        let scenes: Vec<Staged> = self.read("scene")?;
        let mut groupings: Vec<Grouping> = self.read("room")?;
        groupings.extend(self.read::<Grouping>("zone")?);
        Ok(groupings
            .into_iter()
            .filter_map(|grouping| group_of(grouping, &scenes))
            .collect())
    }

    pub fn recall(&self, scene: &str, duration_ms: u32) -> Result {
        let body = json!({ "recall": { "action": "active", "duration": duration_ms } });
        self.put(&format!("scene/{scene}"), body)
    }

    pub fn dim(&self, light: &str, brightness: u8, duration_ms: u32) -> Result {
        let body = match brightness {
            0 => json!({ "on": { "on": false }, "dynamics": { "duration": duration_ms } }),
            _ => json!({
                "on": { "on": true },
                "dimming": { "brightness": brightness },
                "dynamics": { "duration": duration_ms }
            }),
        };
        self.put(&format!("grouped_light/{light}"), body)
    }
}

fn group_of(grouping: Grouping, scenes: &[Staged]) -> Option<HueGroup> {
    let light = grouping
        .services
        .into_iter()
        .find(|service| service.rtype == "grouped_light")?;
    let scenes = scenes
        .iter()
        .filter(|scene| scene.group.rid == grouping.id)
        .map(|scene| HueScene {
            id: scene.id.clone(),
            name: scene.metadata.name.clone(),
        })
        .collect();
    Some(HueGroup {
        id: light.rid,
        name: grouping.metadata.name,
        scenes,
    })
}
