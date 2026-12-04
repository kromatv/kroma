//! A Hue bridge's local API: reached at its address, and trusted by the key its
//! certificate showed when it was paired, since no public authority signs it.

use kroma::http::{Fetch, PeerKey};
use kroma::prelude::*;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

pub const HUE: &str = "hue";
const LINK_BUTTON_NOT_PRESSED: u16 = 101;

#[derive(Debug, Clone, Deserialize)]
pub struct Link {
    pub origin: String,
    pub peer_key: PeerKey,
    pub app_key: String,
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

fn fetch() -> Fetch {
    Fetch::new().purpose(HUE).max_time(5).no_redirects()
}

fn unreachable(origin: &str, error: &kroma::anyhow::Error) -> Error {
    tracing::warn!(%origin, error = %error, "the Hue bridge did not answer");
    Error::new(StatusCode::BAD_GATEWAY, "lights.bridgeUnreachable")
}

pub fn pair(origin: &str) -> Result<Pairing> {
    let peer_key = fetch()
        .peer_key(origin)
        .map_err(|error| unreachable(origin, &error))?;
    let trusted = fetch().pin_key(peer_key.clone());
    let config: Config = trusted
        .get_json(&format!("{origin}/api/0/config"))
        .map_err(|error| unreachable(origin, &error))?;
    let app_key = register(&trusted, origin)?;
    Ok(Pairing {
        id: config.bridgeid.to_ascii_lowercase(),
        name: config.name,
        link: Link {
            origin: origin.to_string(),
            peer_key,
            app_key,
        },
    })
}

fn register(trusted: &Fetch, origin: &str) -> Result<String> {
    let asked = json!({ "devicetype": "kroma#server" });
    let answer: Vec<Registered> = trusted
        .post_json(&format!("{origin}/api"), &asked)
        .and_then(|sent| sent.ensure_ok()?.json())
        .map_err(|error| unreachable(origin, &error))?;
    match answer.into_iter().next() {
        Some(Registered::Success { username }) => Ok(username),
        Some(Registered::Error {
            kind: LINK_BUTTON_NOT_PRESSED,
        }) => Err(Error::new(StatusCode::CONFLICT, "lights.pressLinkButton")),
        _ => Err(Error::new(StatusCode::BAD_GATEWAY, "lights.notABridge")),
    }
}

impl Link {
    fn fetch(&self) -> Fetch {
        fetch()
            .pin_key(self.peer_key.clone())
            .header("hue-application-key", self.app_key.clone())
    }

    fn url(&self, resource: &str) -> String {
        format!("{}/clip/v2/resource/{resource}", self.origin)
    }

    fn read<T: DeserializeOwned>(&self, resource: &str) -> Result<Vec<T>> {
        self.fetch()
            .get_json::<Listed<T>>(&self.url(resource))
            .map(|listed| listed.data)
            .map_err(|error| unreachable(&self.origin, &error))
    }

    fn put(&self, resource: &str, body: &Value) -> Result {
        self.fetch()
            .put_json(&self.url(resource), body)
            .and_then(|sent| sent.ensure_ok())
            .map_err(|error| unreachable(&self.origin, &error))?;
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
        self.put(&format!("scene/{scene}"), &body)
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
        self.put(&format!("grouped_light/{light}"), &body)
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
