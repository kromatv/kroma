use super::Admitted;
use crate::api::stream::extract_webvtt;
use crate::api::util::query;
use crate::db;
use crate::services::subtitles::to_vtt;
use crate::state::SharedState;

/// The WebVTT a translation starts from: the subtitle the request names, or the
/// file's own track. `Err` says why there is none, in words the client shows.
pub(super) async fn webvtt(state: &SharedState, asked: &Admitted) -> Result<String, String> {
    let named = asked.req.source_sub_id.as_deref();
    if let Some(sub_id) = named.filter(|id| !id.trim().is_empty()) {
        return downloaded(state, &asked.item_id, sub_id).await;
    }
    match asked.req.source_track {
        Some(track) => embedded(&asked.abs, track).await,
        None => Err("translate needs a source subtitle (sourceTrack or sourceSubId)".into()),
    }
}

async fn downloaded(state: &SharedState, item_id: &str, sub_id: &str) -> Result<String, String> {
    let (item_id, sub_id) = (item_id.to_string(), sub_id.to_string());
    let found = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::downloaded_sub(&conn, &item_id, &sub_id)?)
    })
    .await;
    let found = found.map_err(|_| "could not read the source subtitle from the database")?;
    let path = found.ok_or("source subtitle not found")?.path;
    let text = tokio::fs::read_to_string(&path).await;
    Ok(to_vtt(&text.map_err(|_| "source subtitle file missing")?))
}

async fn embedded(abs: &str, track: usize) -> Result<String, String> {
    let read = extract_webvtt(abs, track).await;
    let text = read.map(|bytes| to_vtt(&String::from_utf8_lossy(&bytes)));
    text.ok_or_else(|| "could not read the source subtitle track".into())
}
