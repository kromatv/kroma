//! Where the module tells what plays on an account's televisions: the Home
//! Assistant webhook, the other webhook and the MQTT broker that account set,
//! each sent the same JSON. Only an account that manages the server reaches
//! the server's network: any other account's webhooks go to public addresses
//! alone, and it has no broker.

use kroma::http::Fetch;
use kroma::prelude::*;

use crate::mqtt::{self, Broker, MQTT};
use crate::viewing::{Device, Viewing};

const HOME_ASSISTANT: &str = "home-assistant";
const WEBHOOK: &str = "webhook";

#[derive(Debug, Default, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase")]
pub struct Destinations {
    pub home_assistant_url: Option<String>,
    pub webhook_url: Option<String>,
    pub mqtt_broker: Option<String>,
    pub mqtt_user: Option<String>,
    pub mqtt_password: Option<String>,
    pub mqtt_topic: Option<String>,
    pub send_title: bool,
    pub server_network: bool,
}

#[kroma::dto]
pub struct Delivery {
    to: String,
    delivered: bool,
}

#[derive(Debug, Serialize)]
pub struct Message {
    event: String,
    device: Device,
    room: Option<String>,
    kind: String,
    home: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    title: Option<String>,
}

impl Destinations {
    pub async fn of(ctx: &Ctx, account: &str) -> Result<Option<Self>> {
        let sql = "SELECT home_assistant_url, webhook_url, mqtt_broker, mqtt_user, mqtt_password, \
                   mqtt_topic, send_title, server_network FROM destinations WHERE account = ?1";
        ctx.store().optional(sql, (account.to_string(),)).await
    }

    fn each(&self) -> Vec<(&'static str, String)> {
        [
            (HOME_ASSISTANT, &self.home_assistant_url),
            (WEBHOOK, &self.webhook_url),
        ]
        .into_iter()
        .filter_map(|(purpose, url)| Some((purpose, url.as_deref()?.trim().to_string())))
        .filter(|(_, url)| !url.is_empty())
        .collect()
    }

    pub fn broker(&self) -> Option<Broker> {
        if !self.server_network {
            return None;
        }
        Some(
            Broker::at(self.mqtt_broker.as_deref()?)?
                .signed_in(self.mqtt_user.as_deref(), self.mqtt_password.as_deref())
                .under(self.mqtt_topic.as_deref()),
        )
    }
}

impl Message {
    pub fn of(viewing: &Viewing, room: Option<String>, title: Option<String>) -> Self {
        Self {
            event: viewing.event().to_string(),
            device: viewing.device.clone(),
            room,
            kind: viewing.kind.clone(),
            home: viewing.home,
            title,
        }
    }

    fn rehearsal() -> Self {
        Self {
            event: "test".to_string(),
            device: Device {
                id: None,
                name: "KROMA".to_string(),
            },
            room: None,
            kind: "movie".to_string(),
            home: true,
            title: None,
        }
    }
}

pub async fn title(ctx: &Ctx, to: &Destinations, item: &str) -> Option<String> {
    if !to.send_title {
        return None;
    }
    let sql = "SELECT COALESCE(show_title, title) FROM items WHERE id = ?1";
    ctx.db()
        .optional(sql, (item.to_string(),))
        .await
        .unwrap_or_else(|unread| {
            tracing::warn!(error = %unread, "the title could not be read");
            None
        })
}

pub async fn post(to: &Destinations, message: &Message) -> Vec<Delivery> {
    let body = serde_json::to_value(message).unwrap_or_default();
    let mut deliveries = webhooks(to, &body).await;
    if let Some(broker) = to.broker() {
        deliveries.push(publish(broker, message.event.clone(), body.to_string()).await);
    }
    deliveries
}

async fn publish(broker: Broker, event: String, payload: String) -> Delivery {
    let sent = kroma::blocking(move || Ok(mqtt::publish(&broker, &event, payload.as_bytes())?)).await;
    if let Err(refused) = &sent {
        tracing::warn!(error = %refused, "the MQTT broker did not take the viewing");
    }
    Delivery {
        to: MQTT.to_string(),
        delivered: sent.is_ok(),
    }
}

fn fetch(purpose: &'static str, server_network: bool) -> Fetch {
    let fetch = Fetch::new().purpose(purpose).max_time(5).no_redirects();
    if server_network {
        fetch
    } else {
        fetch.public_only()
    }
}

async fn webhooks(to: &Destinations, body: &serde_json::Value) -> Vec<Delivery> {
    let mut deliveries = Vec::new();
    for (purpose, url) in to.each() {
        let body = body.clone();
        let server_network = to.server_network;
        let sent = kroma::blocking(move || {
            fetch(purpose, server_network)
                .post_json(&url, &body)?
                .ensure_ok()?;
            Ok(())
        })
        .await;
        if let Err(refused) = &sent {
            tracing::warn!(to = purpose, error = %refused, "a webhook did not take the viewing");
        }
        deliveries.push(Delivery {
            to: purpose.to_string(),
            delivered: sent.is_ok(),
        });
    }
    deliveries
}

#[kroma::post("/rehearse")]
pub async fn rehearse(ctx: Ctx, user: User) -> Result<Vec<Delivery>> {
    let to = Destinations::of(&ctx, &user.id).await?.unwrap_or_default();
    Ok(post(&to, &Message::rehearsal()).await)
}
