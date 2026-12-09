//! What each account sets of its own home automation: its Home Assistant
//! webhook, another webhook, an MQTT broker when it manages the server, and
//! whether to name the title.

use kroma::http::address::web_target;
use kroma::prelude::*;

use crate::mqtt::Broker;

const LONGEST_ADDRESS: usize = 2048;

#[kroma::dto]
pub struct Account {
    server_network: bool,
}

#[kroma::dto]
pub struct Automation {
    home_assistant_url: Option<String>,
    webhook_url: Option<String>,
    mqtt_broker: Option<String>,
    mqtt_user: Option<String>,
    mqtt_password_set: bool,
    mqtt_topic: Option<String>,
    send_title: bool,
}

#[kroma::dto]
pub struct NewAutomation {
    home_assistant_url: Option<String>,
    webhook_url: Option<String>,
    mqtt_broker: Option<String>,
    mqtt_user: Option<String>,
    mqtt_password: Option<String>,
    mqtt_topic: Option<String>,
    send_title: bool,
}

fn given(field: Option<String>) -> Option<String> {
    field
        .map(|field| field.trim().to_string())
        .filter(|field| !field.is_empty())
}

fn webhook(url: Option<String>, server_network: bool) -> Result<Option<String>> {
    let Some(url) = given(url) else {
        return Ok(None);
    };
    let target = web_target(&url)
        .filter(|_| url.len() <= LONGEST_ADDRESS)
        .ok_or_else(|| Error::bad_request("lights.badUrl"))?;
    if target.is_local() && !server_network {
        return Err(Error::bad_request("lights.localAddress"));
    }
    Ok(Some(url))
}

fn broker(url: Option<String>, server_network: bool) -> Result<Option<String>> {
    let Some(url) = given(url) else {
        return Ok(None);
    };
    if !server_network {
        return Err(Error::forbidden());
    }
    Broker::at(&url)
        .filter(|_| url.len() <= LONGEST_ADDRESS)
        .map(|_| Some(url))
        .ok_or_else(|| Error::bad_request("lights.badBroker"))
}

impl NewAutomation {
    fn checked(self, server_network: bool) -> Result<Self> {
        let mqtt_broker = broker(self.mqtt_broker, server_network)?;
        let with_broker = |field: Option<String>| mqtt_broker.as_ref().and(given(field));
        Ok(Self {
            home_assistant_url: webhook(self.home_assistant_url, server_network)?,
            webhook_url: webhook(self.webhook_url, server_network)?,
            mqtt_user: with_broker(self.mqtt_user),
            mqtt_topic: with_broker(self.mqtt_topic),
            mqtt_password: self
                .mqtt_password
                .map(|password| with_broker(Some(password)).unwrap_or_default()),
            mqtt_broker,
            send_title: self.send_title,
        })
    }
}

#[kroma::get("/account")]
pub async fn account(user: User) -> Account {
    Account {
        server_network: user.can(Permission::SettingsManage),
    }
}

#[kroma::get("/automation")]
pub async fn automation(ctx: Ctx, user: User) -> Result<Automation> {
    let sql = "SELECT home_assistant_url, webhook_url, mqtt_broker, mqtt_user, \
               mqtt_password IS NOT NULL AS mqtt_password_set, mqtt_topic, send_title \
               FROM destinations WHERE account = ?1";
    let kept = ctx.store().optional(sql, (user.id.clone(),)).await?;
    Ok(kept.unwrap_or_default())
}

/// Keep what `user` set. A password left out keeps the one kept, and an empty
/// one clears it; a broker left blank clears the broker's fields too.
#[kroma::put("/automation")]
pub async fn set_automation(ctx: Ctx, user: User, change: NewAutomation) -> Result<Automation> {
    let server_network = user.can(Permission::SettingsManage);
    let change = change.checked(server_network)?;
    let sql = "INSERT INTO destinations (account, home_assistant_url, webhook_url, mqtt_broker, \
               mqtt_user, mqtt_password, mqtt_topic, send_title, server_network) \
               VALUES (?1, ?2, ?3, ?4, ?5, NULLIF(?6, ''), ?7, ?8, ?9) \
               ON CONFLICT(account) DO UPDATE SET \
               home_assistant_url = excluded.home_assistant_url, \
               webhook_url = excluded.webhook_url, mqtt_broker = excluded.mqtt_broker, \
               mqtt_user = excluded.mqtt_user, \
               mqtt_password = CASE WHEN excluded.mqtt_broker IS NULL THEN NULL \
               WHEN ?6 IS NULL THEN destinations.mqtt_password ELSE NULLIF(?6, '') END, \
               mqtt_topic = excluded.mqtt_topic, send_title = excluded.send_title, \
               server_network = excluded.server_network";
    let row = (
        user.id.clone(),
        change.home_assistant_url,
        change.webhook_url,
        change.mqtt_broker,
        change.mqtt_user,
        change.mqtt_password,
        change.mqtt_topic,
        change.send_title,
        server_network,
    );
    ctx.store().execute(sql, row).await?;
    automation(ctx, user).await
}
