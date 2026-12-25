//! The films, shows, seasons and episodes an admin marked to keep.

use std::collections::HashSet;

use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::ui::{ActionCall, ActionResult, TitleKind};

use crate::matches::Match;
use crate::rows::forget;
use crate::titles;

const BY_TITLE: &str = "SELECT key, kind, title, season, episode, kept_at FROM keeps \
                        ORDER BY title COLLATE NOCASE, season, episode";

#[kroma::dto]
pub struct Keep {
    key: String,
    kind: String,
    title: String,
    season: Option<u32>,
    episode: Option<u32>,
    kept_at: i64,
}

/// What to keep: `id` is an item's for a `movie` or an `episode`, and a show's
/// for a `show` or one `season` of it.
#[kroma::dto]
#[derive(Clone)]
pub struct KeepBody {
    pub kind: String,
    pub id: String,
    pub season: Option<u32>,
}

/// The marks, as the rules read them.
pub struct Keeps(HashSet<String>);

impl Keeps {
    pub async fn read(ctx: &Ctx) -> Result<Self> {
        let keys: Vec<String> = ctx.store().all("SELECT key FROM keeps", ()).await?;
        Ok(Self(keys.into_iter().collect()))
    }

    pub fn hold(&self, found: &Match) -> bool {
        let show = found.show.as_deref();
        let marks = [
            Some(item_key(&found.item)),
            show.map(show_key),
            show.zip(found.season)
                .map(|(show, season)| season_key(show, season)),
        ];
        marks.iter().flatten().any(|key| self.0.contains(key))
    }
}

fn item_key(item: &str) -> String {
    format!("item:{item}")
}

fn show_key(show: &str) -> String {
    format!("show:{show}")
}

fn season_key(show: &str, season: u32) -> String {
    format!("season:{season}:{show}")
}

/// Marks what `body` names, and answers its title.
pub async fn mark(ctx: &Ctx, body: &KeepBody) -> Result<String> {
    let keep = described(ctx, body).await?;
    let title = keep.title.clone();
    let sql = "INSERT OR IGNORE INTO keeps (key, kind, title, season, episode, kept_at) \
               VALUES (?1, ?2, ?3, ?4, ?5, ?6)";
    let row = (
        keep.key,
        keep.kind,
        keep.title,
        keep.season,
        keep.episode,
        now_ms(),
    );
    ctx.store().execute(sql, row).await?;
    Ok(title)
}

async fn described(ctx: &Ctx, body: &KeepBody) -> Result<Keep> {
    match (body.kind.as_str(), body.season) {
        ("movie" | "episode", _) => item_keep(ctx, &body.id).await,
        ("show", _) => show_keep(ctx, &body.id, None).await,
        ("season", Some(season)) => show_keep(ctx, &body.id, Some(season)).await,
        _ => Err(Error::bad_request("keeps.unknownKind")),
    }
}

async fn item_keep(ctx: &Ctx, item: &str) -> Result<Keep> {
    let found = titles::named(ctx, &[item.to_string()]).await?;
    let title = found.into_iter().next().ok_or_else(unknown)?;
    Ok(Keep {
        key: item_key(item),
        kind: title.kind,
        title: title.title,
        season: title.season,
        episode: title.episode,
        ..Keep::default()
    })
}

async fn show_keep(ctx: &Ctx, show: &str, season: Option<u32>) -> Result<Keep> {
    let title = titles::show_named(ctx, show).await?.ok_or_else(unknown)?;
    let (kind, key) = match season {
        Some(season) => ("season", season_key(show, season)),
        None => ("show", show_key(show)),
    };
    Ok(Keep {
        key,
        kind: kind.into(),
        title,
        season,
        ..Keep::default()
    })
}

fn unknown() -> Error {
    Error::not_found("keeps.unknownTitle")
}

#[kroma::get("/keeps", requires = "settings.manage")]
pub async fn keeps(ctx: Ctx) -> Result<Vec<Keep>> {
    ctx.store().all(BY_TITLE, ()).await
}

#[kroma::post("/keeps", requires = "settings.manage")]
pub async fn keep(ctx: Ctx, body: KeepBody) -> Result<()> {
    mark(&ctx, &body).await?;
    Ok(())
}

#[kroma::delete("/keeps/{key}", requires = "settings.manage")]
pub async fn stop_keeping(ctx: Ctx, key: String) -> Result<()> {
    forget(&ctx, "DELETE FROM keeps WHERE key = ?1", key).await
}

#[kroma::post("/actions/keep", requires = "settings.manage")]
pub async fn keep_from_menu(ctx: Ctx, call: ActionCall) -> Result<ActionResult> {
    let kind = match call.kind {
        TitleKind::Movie => "movie",
        TitleKind::Show => "show",
        TitleKind::Episode => "episode",
    };
    let body = KeepBody {
        kind: kind.into(),
        id: call.id,
        season: None,
    };
    let title = mark(&ctx, &body).await?;
    Ok(ActionResult::notice("actions.kept").with("title", title))
}
