//! The Acquisition module's admin API (`/acquisition/*`): the free-text manual
//! indexer search, the torrent analysis (file list + kind), and the manual add
//! (grab a pasted magnet / .torrent and import it). Mounted behind the module's
//! enabled-gate by the host, so the whole surface 404s while the module is
//! disabled. The download QUEUE routes stay in `kroma-torrent`.

use kroma::prelude::*;
use kroma::Host;

use crate::dtos::{
    AnalyzeBody, ManualAddBody, ManualSearchBody, ManualSearchView, TorrentAnalysis,
    TorrentFileView,
};
use crate::http::{bad, require_any, run, ACQUIRERS};
use crate::points::torrents::GrabSpec;
use crate::wire::Queued;

pub(crate) fn routes() -> Routes {
    routes![manual_search, analyze, manual_add]
}

/// `POST /acquisition/search` free-text sweep of every indexer,
/// returning parsed releases best-first for the admin to pick from.
#[kroma::post("/acquisition/search")]
async fn manual_search(ctx: Ctx, user: User, body: ManualSearchBody) -> Result<ManualSearchView> {
    require_any(&user, ACQUIRERS)?;
    let host = Host::from(ctx);
    run(move || crate::search::manual_search(&host, &body)).await
}

/// `POST /acquisition/analyze` fetch the torrent's file list (metadata
/// only, no download) and classify what it holds, so the admin can select
/// episodes / confirm the entity before grabbing.
#[kroma::post("/acquisition/analyze")]
async fn analyze(ctx: Ctx, user: User, body: AnalyzeBody) -> Result<TorrentAnalysis> {
    require_any(&user, ACQUIRERS)?;
    let magnet = required_link(&body.magnet_or_url)?;
    let host = Host::from(ctx);
    run(move || analysis(&host, &magnet)).await
}

fn analysis(host: &Host, magnet: &str) -> anyhow::Result<TorrentAnalysis> {
    let entries = crate::peers::downloads::list_files(host, magnet)?;
    let listed: Vec<(String, u64)> = entries
        .iter()
        .map(|e| (e.path.clone(), e.size_bytes))
        .collect();
    let content = kroma_scene::classify(&listed);
    let files = entries
        .iter()
        .zip(content.files.iter())
        .map(|(e, c)| TorrentFileView {
            index: e.index,
            path: e.path.clone(),
            size_bytes: e.size_bytes,
            is_video: c.is_video,
            season: c.season,
            episode: c.episode,
        })
        .collect();
    Ok(TorrentAnalysis {
        kind: content.kind.as_str().to_string(),
        seasons: content.seasons,
        files,
    })
}

/// `POST /acquisition/add` grab a pasted magnet / `.torrent` URL (or a
/// manual-search result) and import it as the given kind into the right library.
#[kroma::post("/acquisition/add")]
async fn manual_add(ctx: Ctx, user: User, body: ManualAddBody) -> Result<Queued> {
    require_any(&user, ACQUIRERS)?;
    let spec = add_spec(body)?;
    let host = Host::from(ctx);
    let grabbing = host.clone();
    let row = run(move || Ok(crate::peers::downloads::grab(&grabbing, &spec)?)).await?;
    let id = row.id.clone();
    crate::peers::downloads::activate_later(host, row.id);
    Ok(Queued { id })
}

fn add_spec(body: ManualAddBody) -> Result<GrabSpec> {
    let magnet = required_link(&body.magnet_or_url)?;
    if !matches!(body.kind.as_str(), "movie" | "episode" | "season") {
        return Err(bad("kind must be movie, episode or season"));
    }
    let title = trimmed(body.title.as_deref());
    let release_title =
        release_title_of(body.release_title.as_deref(), &magnet, title.as_deref());
    Ok(GrabSpec {
        magnet_or_url: magnet,
        protocol: body.protocol.unwrap_or_default(),
        kind: body.kind,
        tmdb_id: body.tmdb_id.unwrap_or(0),
        title,
        year: body.year,
        season: body.season,
        episodes: body.episode.map(|e| vec![e]),
        release_title,
        only_files: body.only_files.filter(|f| !f.is_empty()),
        details_url: trimmed(body.details_url.as_deref()),
        ..GrabSpec::default()
    })
}

fn required_link(link: &str) -> Result<String> {
    match link.trim() {
        "" => Err(bad("a magnet or .torrent URL is required")),
        link => Ok(link.to_string()),
    }
}

fn trimmed(text: Option<&str>) -> Option<String> {
    let text = text?.trim();
    (!text.is_empty()).then(|| text.to_owned())
}

fn release_title_of(named: Option<&str>, magnet: &str, title: Option<&str>) -> String {
    named
        .map(str::trim)
        .filter(|name| !name.is_empty())
        .map(str::to_string)
        .or_else(|| magnet_display_name(magnet))
        .or_else(|| title.map(str::to_string))
        .unwrap_or_else(|| "manual".to_string())
}

fn magnet_display_name(magnet: &str) -> Option<String> {
    let idx = magnet.find("dn=")?;
    let raw: String = magnet[idx + 3..]
        .chars()
        .take_while(|&c| c != '&')
        .collect();
    let decoded = raw.replace('+', " ").replace("%20", " ");
    let trimmed = decoded.trim();
    (!trimmed.is_empty()).then(|| trimmed.to_string())
}

#[cfg(test)]
mod tests;
