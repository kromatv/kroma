//! `/download-clients` management: the seeded embedded engine row plus every
//! client an installed engine module answers for, with a live connection test.
//! Gated on `settings.manage`; passwords and settings are write-only.

use std::sync::Arc;

use kroma::prelude::*;
use kroma::primitives::{now_ms, random_token, short_hash};

use crate::db::{self, DownloadClientRow, EMBEDDED_CLIENT_ID};
use crate::downloads::QueueNow;
use crate::points::torrents::client::Peer;
use crate::{ClientTestResult, DownloadClientView, DownloadClientsView, DownloadManager, EngineState, FolderMapping, SaveDownloadClientBody};

fn view_of(
    row: &DownloadClientRow,
    state: crate::EngineState,
    starting_for_ms: Option<i64>,
    protocols: Vec<String>,
) -> DownloadClientView {
    DownloadClientView {
        state,
        starting_for_ms,
        id: row.id.clone(),
        kind: row.kind.clone(),
        name: row.name.clone(),
        url: row.url.clone(),
        username: row.username.clone(),
        has_password: !row.password.is_empty(),
        configured_settings: row
            .settings
            .iter()
            .filter(|(_, value)| !value.is_empty())
            .map(|(key, _)| key.clone())
            .collect(),
        folders: row.folders.clone(),
        protocols,
        enabled: row.enabled,
        priority: row.priority,
        created_at: row.created_at,
        builtin: row.id == EMBEDDED_CLIENT_ID,
    }
}

fn listed(manager: &DownloadManager, now: &QueueNow, row: &DownloadClientRow) -> DownloadClientView {
    let state = match row.id == EMBEDDED_CLIENT_ID {
        true => now.embedded_state(row.enabled),
        false => EngineState::Unknown,
    };
    let starting = (state == EngineState::Starting)
        .then(|| now.starting_for())
        .flatten();
    view_of(row, state, starting, manager.protocols_of(row))
}

fn not_found() -> Error {
    Error::not_found("error.clientNotFound")
}

/// `GET /download-clients`
#[kroma::get("/download-clients", requires = "settings.manage")]
pub async fn clients(ctx: Ctx) -> Result<DownloadClientsView> {
    let manager = ctx.state::<DownloadManager>()?;
    let store = (**ctx).store().clone();
    kroma::blocking(move || {
        let now = db::queue_now(&store)?;
        let rows = db::list_download_clients(&*store.get()?)?;
        let clients = rows.iter().map(|row| listed(&manager, &now, row)).collect();
        Ok(DownloadClientsView { clients })
    })
    .await
}

/// `POST /download-clients` add an external engine.
#[kroma::post("/download-clients", requires = "settings.manage")]
pub async fn create_client(ctx: Ctx, body: SaveDownloadClientBody) -> Result<DownloadClientView> {
    let kind = body.kind.as_deref().unwrap_or_default().trim().to_string();
    let probe = (ctx.clone(), kind.clone());
    let answered = kroma::blocking(move || Ok(Peer::named(&probe.0, &probe.1).is_ok())).await?;
    if kind == crate::engine::EMBEDDED_KIND || !answered {
        return Err(Error::bad_request(format!(
            "no installed engine module answers for the {kind:?} client"
        )));
    }
    let row = new_client(kind, body)?;
    let manager = ctx.state::<DownloadManager>()?;
    let store = (**ctx).store().clone();
    kroma::blocking(move || {
        db::insert_download_client(&store, &row)?;
        let protocols = manager.protocols_of(&row);
        Ok(view_of(&row, EngineState::Unknown, None, protocols))
    })
    .await
}

fn new_client(kind: String, body: SaveDownloadClientBody) -> Result<DownloadClientRow> {
    let url = body.url.as_deref().map(str::trim).unwrap_or_default().to_string();
    if url.is_empty() {
        return Err(Error::bad_request("url is required"));
    }
    let folders = checked(body.folders.as_ref())?.unwrap_or_default();
    let name = body.name.as_deref().map(str::trim).filter(|s| !s.is_empty());
    Ok(DownloadClientRow {
        id: short_hash(&format!("dlclient|{url}|{}", random_token())),
        name: name.unwrap_or(kind.as_str()).to_string(),
        kind,
        url,
        username: body.username.unwrap_or_default().trim().to_string(),
        password: body.password.unwrap_or_default(),
        settings: body
            .settings
            .unwrap_or_default()
            .into_iter()
            .filter(|(_, value)| !value.is_empty())
            .collect(),
        folders,
        enabled: body.enabled.unwrap_or(true),
        priority: body.priority.unwrap_or(0),
        created_at: now_ms(),
    })
}

fn checked(folders: Option<&FolderMapping>) -> Result<Option<FolderMapping>> {
    folders
        .map(|sent| {
            sent.checked()
                .ok_or_else(|| Error::bad_request("dlclients.halfMapped"))
        })
        .transpose()
}

/// `PUT /download-clients/:id` partial update (kind is immutable;
/// empty password keeps the stored secret).
#[kroma::put("/download-clients/{id}", requires = "settings.manage")]
pub async fn update_client(ctx: Ctx, id: String, body: SaveDownloadClientBody) -> Result<DownloadClientView> {
    let enabled = body.enabled;
    if !save_changes(&ctx, id.clone(), body).await? {
        return Err(not_found());
    }
    let manager = ctx.state::<DownloadManager>()?;
    if id == EMBEDDED_CLIENT_ID {
        follow_the_switch(&ctx, &manager, enabled).await?;
    }
    read_back(&ctx, manager, id).await
}

async fn save_changes(ctx: &Ctx, id: String, mut body: SaveDownloadClientBody) -> Result<bool> {
    body.folders = checked(body.folders.as_ref())?;
    let store = (**ctx).store().clone();
    kroma::blocking(move || Ok(db::update_download_client(&store, &id, &changes_of(&body))?)).await
}

async fn read_back(
    ctx: &Ctx,
    manager: Arc<DownloadManager>,
    id: String,
) -> Result<DownloadClientView> {
    let store = (**ctx).store().clone();
    let view = kroma::blocking(move || {
        let conn = store.get()?;
        let row = db::get_download_client(&conn, &id)?;
        Ok(row.map(|row| view_of(&row, EngineState::Unknown, None, manager.protocols_of(&row))))
    })
    .await?;
    view.ok_or_else(not_found)
}

fn changes_of(body: &SaveDownloadClientBody) -> db::ClientChanges<'_> {
    db::ClientChanges {
        name: body.name.as_deref().map(str::trim).filter(|s| !s.is_empty()),
        url: body.url.as_deref().map(str::trim).filter(|s| !s.is_empty()),
        username: body.username.as_deref().map(str::trim),
        password: body.password.as_deref().filter(|s| !s.is_empty()),
        settings: body.settings.as_ref(),
        folders: body.folders.as_ref(),
        enabled: body.enabled,
        priority: body.priority,
    }
}

async fn follow_the_switch(ctx: &Ctx, manager: &Arc<DownloadManager>, enabled: Option<bool>) -> Result {
    let downloads = Arc::clone(manager);
    match enabled {
        Some(true) => {
            let host = ctx.clone();
            kroma::tokio::spawn(async move {
                downloads.ensure_rqbit(&*host).await;
                downloads.resume_after_enable();
            });
            Ok(())
        }
        Some(false) => {
            kroma::blocking(move || {
                downloads.disable_embedded();
                Ok(())
            })
            .await
        }
        None => Ok(()),
    }
}

/// `DELETE /download-clients/:id` (the embedded row is permanent).
#[kroma::delete("/download-clients/{id}", requires = "settings.manage")]
pub async fn delete_client(ctx: Ctx, id: String) -> Result {
    if id == EMBEDDED_CLIENT_ID {
        return Err(Error::bad_request("the embedded engine cannot be deleted"));
    }
    let store = (**ctx).store().clone();
    let deleted = kroma::blocking(move || Ok(db::delete_download_client(&store, &id)?)).await?;
    match deleted {
        true => Ok(()),
        false => Err(not_found()),
    }
}

/// `POST /download-clients/:id/test` live reachability probe.
#[kroma::post("/download-clients/{id}/test", requires = "settings.manage")]
pub async fn test_client(ctx: Ctx, id: String) -> Result<ClientTestResult> {
    let manager = ctx.state::<DownloadManager>()?;
    let store = (**ctx).store().clone();
    let result = kroma::blocking(move || {
        let conn = store.get()?;
        let Some(row) = db::get_download_client(&conn, &id)? else {
            return Ok(None);
        };
        drop(conn);
        Ok(Some(tested(manager.engine_for(&row).and_then(|engine| engine.test()))))
    })
    .await?;
    result.ok_or_else(not_found)
}

fn tested(outcome: anyhow::Result<String>) -> ClientTestResult {
    match outcome {
        Ok(version) => ClientTestResult {
            ok: true,
            version: Some(version),
            error: None,
        },
        Err(e) => ClientTestResult {
            ok: false,
            version: None,
            error: Some(format!("{e:#}")),
        },
    }
}
