//! What an operator can do to a row, or to every active row at once: pause,
//! resume, ask the tracker for peers, retry the failed step, remove.

use kroma::host::run_blocking;
use kroma::prelude::*;

use super::require_downloads;
use crate::{db, DownloadManager};

pub fn plain() -> Router {
    Router::new().route("/downloads/{id}", delete(remove))
}

#[kroma::dto]
pub struct BulkActionResult {
    count: usize,
}

fn refusal(error: &anyhow::Error) -> Error {
    match format!("{error:#}") {
        text if text.contains("not found") => Error::not_found("error.downloadNotFound"),
        text => Error::bad_request(text),
    }
}

async fn act<F>(ctx: Ctx, user: &User, action: F) -> Result
where
    F: FnOnce(&DownloadManager) -> anyhow::Result<()> + Send + 'static,
{
    require_downloads(user)?;
    let manager = ctx.state::<DownloadManager>()?;
    let outcome = kroma::blocking(move || Ok(action(&manager))).await?;
    outcome.map_err(|e| refusal(&e))
}

async fn bulk(ctx: Ctx, user: &User, action: fn(&DownloadManager) -> anyhow::Result<usize>) -> Result<BulkActionResult> {
    require_downloads(user)?;
    let manager = ctx.state::<DownloadManager>()?;
    let count = kroma::blocking(move || Ok(action(&manager))).await?;
    let count = count.map_err(|e| Error::bad_request(format!("{e:#}")))?;
    Ok(BulkActionResult { count })
}

#[kroma::post("/downloads/{id}/pause")]
pub async fn pause(ctx: Ctx, user: User, id: String) -> Result {
    act(ctx, &user, move |downloads| downloads.pause(&id)).await
}

#[kroma::post("/downloads/{id}/resume")]
pub async fn resume(ctx: Ctx, user: User, id: String) -> Result {
    act(ctx, &user, move |downloads| downloads.resume(&id)).await
}

/// Asks the tracker for more peers on one download.
#[kroma::post("/downloads/{id}/reannounce")]
pub async fn reannounce(ctx: Ctx, user: User, id: String) -> Result {
    act(ctx, &user, move |downloads| downloads.reannounce(&id)).await
}

#[kroma::post("/downloads/pause-all")]
pub async fn pause_all(ctx: Ctx, user: User) -> Result<BulkActionResult> {
    bulk(ctx, &user, DownloadManager::pause_all).await
}

#[kroma::post("/downloads/resume-all")]
pub async fn resume_all(ctx: Ctx, user: User) -> Result<BulkActionResult> {
    bulk(ctx, &user, DownloadManager::resume_all).await
}

#[kroma::post("/downloads/reannounce")]
pub async fn reannounce_all(ctx: Ctx, user: User) -> Result<BulkActionResult> {
    bulk(ctx, &user, DownloadManager::reannounce_all).await
}

/// Re-attempts a failed step in the background: a `completed` download whose
/// import failed is re-imported without re-downloading, a `failed` grab is reset
/// and re-added.
#[kroma::post("/downloads/{id}/retry")]
pub async fn retry(ctx: Ctx, user: User, id: String) -> Result {
    require_downloads(&user)?;
    let ledger = (**ctx).db().clone();
    let lookup = id.clone();
    let status = kroma::blocking(move || {
        let conn = ledger.get()?;
        Ok(db::get_download(&conn, &lookup)?.map(|row| row.status))
    })
    .await?;
    match status.as_deref() {
        None => Err(Error::not_found("error.downloadNotFound")),
        Some("imported") => reimport_imported(ctx, id).await,
        Some("completed") => {
            reimport(&ctx);
            Ok(())
        }
        Some(_) => readd(ctx, id).await,
    }
}

async fn reimport_imported(ctx: Ctx, id: String) -> Result {
    let ledger = (**ctx).db().clone();
    kroma::blocking(move || Ok(db::set_download_status(&ledger, &id, "completed", None)?)).await?;
    reimport(&ctx);
    Ok(())
}

fn reimport(ctx: &Ctx) {
    ctx.trigger_job("acquisition.import", "retry-import");
}

async fn readd(ctx: Ctx, id: String) -> Result {
    let manager = ctx.state::<DownloadManager>()?;
    let reset = manager.clone();
    let row = kroma::blocking(move || Ok(reset.retry(&id))).await?;
    let row = row.map_err(|e| refusal(&e))?;
    kroma::tokio::spawn(async move {
        let _ = run_blocking(move || manager.activate(&*ctx, &row)).await;
    });
    Ok(())
}

#[derive(Debug, Deserialize)]
struct RemoveParams {
    #[serde(rename = "deleteData", default)]
    delete_data: bool,
}

async fn remove(
    ctx: Ctx,
    user: User,
    Path(id): Path<String>,
    Query(params): Query<RemoveParams>,
) -> Result<StatusCode> {
    act(ctx, &user, move |downloads| downloads.remove(&id, params.delete_data)).await?;
    Ok(StatusCode::NO_CONTENT)
}
