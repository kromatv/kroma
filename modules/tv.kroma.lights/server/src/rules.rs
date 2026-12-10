//! What the lights of an account's room do when one of its televisions there
//! starts, pauses or ends a title: recall a Hue scene, or dim a Hue room or
//! zone, over some seconds.

use kroma::db::PooledConn;
use kroma::prelude::*;

use crate::bridge;
use crate::hue::Lights;
use crate::viewing::Viewing;

const EVENTS: [&str; 6] = [
    "started", "paused", "resumed", "credits", "ended", "stopped",
];
const CINEMA: [(&str, u8, u32); 6] = [
    ("started", 10, 3),
    ("paused", 40, 2),
    ("resumed", 10, 2),
    ("credits", 60, 30),
    ("ended", 100, 5),
    ("stopped", 100, 3),
];
const LONGEST_SECONDS: u32 = 3600;
const COLUMNS: &str = "id, room, event, light, light_name, scene, scene_name, brightness, seconds";

#[kroma::dto]
pub struct Rule {
    id: i64,
    room: String,
    event: String,
    light: String,
    light_name: String,
    scene: Option<String>,
    scene_name: Option<String>,
    brightness: Option<u8>,
    seconds: u32,
}

#[kroma::dto]
pub struct NewRule {
    room: String,
    event: String,
    light: String,
    light_name: String,
    scene: Option<String>,
    scene_name: Option<String>,
    brightness: Option<u8>,
    seconds: u32,
}

#[kroma::dto]
pub struct Target {
    room: String,
    light: String,
    light_name: String,
}

fn is_resource(id: &str) -> bool {
    id.len() == 36
        && id.char_indices().all(|(at, character)| match at {
            8 | 13 | 18 | 23 => character == '-',
            _ => character.is_ascii_hexdigit(),
        })
}

impl NewRule {
    fn aims_at_a_light(&self) -> bool {
        !self.room.trim().is_empty()
            && EVENTS.contains(&self.event.as_str())
            && is_resource(&self.light)
    }

    fn does_one_thing(&self) -> bool {
        match (&self.scene, self.brightness) {
            (Some(scene), None) => is_resource(scene),
            (None, Some(brightness)) => brightness <= 100,
            _ => false,
        }
    }

    fn checked(self) -> Result<Self> {
        let valid =
            self.aims_at_a_light() && self.does_one_thing() && self.seconds <= LONGEST_SECONDS;
        valid
            .then_some(self)
            .ok_or_else(|| Error::bad_request("lights.badRule"))
    }
}

impl Rule {
    fn play(&self, lights: &Lights) -> Result {
        let duration_ms = self.seconds.saturating_mul(1000);
        match &self.scene {
            Some(scene) => lights.recall(scene, duration_ms),
            None => lights.dim(&self.light, self.brightness.unwrap_or(0), duration_ms),
        }
    }
}

#[kroma::get("/rules")]
pub async fn rules(ctx: Ctx, user: User) -> Result<Vec<Rule>> {
    let sql = format!("SELECT {COLUMNS} FROM rules WHERE account = ?1 ORDER BY room, id");
    ctx.store().all(&sql, (user.id.clone(),)).await
}

#[kroma::post("/rules")]
pub async fn add_rule(ctx: Ctx, user: User, rule: NewRule) -> Result<Rule> {
    let rule = rule.checked()?;
    let sql = format!(
        "INSERT INTO rules \
         (account, room, event, light, light_name, scene, scene_name, brightness, seconds) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9) RETURNING {COLUMNS}"
    );
    let row = (
        user.id.clone(),
        rule.room.trim().to_string(),
        rule.event,
        rule.light,
        rule.light_name,
        rule.scene,
        rule.scene_name,
        rule.brightness,
        rule.seconds,
    );
    ctx.store().one(&sql, row).await
}

#[kroma::delete("/rules/{id}")]
pub async fn remove_rule(ctx: Ctx, user: User, id: i64) -> Result {
    match ctx
        .store()
        .execute(
            "DELETE FROM rules WHERE id = ?1 AND account = ?2",
            (id, user.id.clone()),
        )
        .await?
    {
        0 => Err(Error::not_found("lights.unknownRule")),
        _ => Ok(()),
    }
}

/// Replace a room's rules with the cinema ones: low when the title starts,
/// half when it pauses, a slow rise through the credits, full at the end.
#[kroma::post("/rules/cinema")]
pub async fn cinema(ctx: Ctx, user: User, target: Target) -> Result<Vec<Rule>> {
    let room = target.room.trim().to_string();
    if room.is_empty() || !is_resource(&target.light) {
        return Err(Error::bad_request("lights.badRule"));
    }
    let owned = Owned {
        account: user.id.clone(),
        room: room.clone(),
    };
    ctx.store()
        .run(move |conn| replace(conn, &owned, &target))
        .await?;
    let sql = format!("SELECT {COLUMNS} FROM rules WHERE account = ?1 AND room = ?2 ORDER BY id");
    ctx.store().all(&sql, (user.id.clone(), room)).await
}

/// A room of one account's home.
pub struct Owned {
    pub account: String,
    pub room: String,
}

fn replace(conn: &mut PooledConn, owned: &Owned, target: &Target) -> Result {
    let held = conn.transaction()?;
    held.execute(
        "DELETE FROM rules WHERE account = ?1 AND room = ?2",
        (&owned.account, &owned.room),
    )?;
    for (event, brightness, seconds) in CINEMA {
        held.execute(
            "INSERT INTO rules (account, room, event, light, light_name, brightness, seconds) \
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            (
                &owned.account,
                &owned.room,
                event,
                &target.light,
                &target.light_name,
                brightness,
                seconds,
            ),
        )?;
    }
    held.commit()?;
    Ok(())
}

async fn due(ctx: &Ctx, owned: Owned, event: &str) -> Result<Vec<Rule>> {
    let sql = format!(
        "SELECT {COLUMNS} FROM rules WHERE account = ?1 AND room = ?2 AND event = ?3 ORDER BY id"
    );
    ctx.store()
        .all(&sql, (owned.account, owned.room, event.to_string()))
        .await
}

/// Play the rules of the `owned` room for the moment `viewing` reached, on
/// its account's bridge. A rule the bridge refuses is logged and the others
/// still play.
pub async fn play(ctx: &Ctx, owned: Owned, viewing: &Viewing) -> Result {
    let account = owned.account.clone();
    let due = due(ctx, owned, viewing.event()).await?;
    let Some(link) = bridge::link(ctx, &account).await?.filter(|_| !due.is_empty()) else {
        return Ok(());
    };
    let ctx = ctx.clone();
    let playing = viewing.device.id.clone();
    kroma::blocking(move || {
        let watching = bridge::Watching {
            account: &account,
            device: playing.as_deref(),
        };
        let reach = bridge::reach_while(&ctx, &link, &watching);
        let lights = link.through(&reach);
        for rule in &due {
            if let Err(refused) = rule.play(&lights) {
                tracing::warn!(rule = rule.id, error = %refused, "the Hue bridge did not play a rule");
            }
        }
        Ok(())
    })
    .await
}
