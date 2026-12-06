//! Where the module tells what plays: the Home Assistant webhook, the other
//! webhook and the MQTT broker the admin set in its settings, each sent the
//! same JSON.

use kroma::host::config;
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
    pub async fn read() -> Self {
        kroma::blocking(|| Ok(config::read::<Self>()?))
            .await
            .unwrap_or_else(|unread| {
                tracing::warn!(error = %unread, "the lights settings could not be read");
                Self::default()
            })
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

async fn webhooks(to: &Destinations, body: &serde_json::Value) -> Vec<Delivery> {
    let mut deliveries = Vec::new();
    for (purpose, url) in to.each() {
        let body = body.clone();
        let sent = kroma::blocking(move || {
            Fetch::new()
                .purpose(purpose)
                .max_time(5)
                .no_redirects()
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

#[kroma::post("/rehearse", requires = "settings.manage")]
pub async fn rehearse() -> Vec<Delivery> {
    post(&Destinations::read().await, &Message::rehearsal()).await
}
