//! Acquisition wire types: the interactive-search scoring shape, the manual
//! search / add bodies, and the torrent-analysis views. Pure data (serde); the
//! download-queue / client / organize / VPN views stay in `kroma-torrent`.

use serde::{Deserialize, Serialize};

/// One score-explanation line (mirrors `kroma_scene::ScoreLine` on the wire).
/// `code` is the stable key a screen translates with `params`; `rule` holds
/// the same code and `note` the English, for a caller that reads neither.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoreLineView {
    pub rule: String,
    pub delta: i32,
    pub note: String,
    pub code: String,
    pub params: kroma_scene::Params,
}

impl From<&kroma_scene::ScoreLine> for ScoreLineView {
    fn from(line: &kroma_scene::ScoreLine) -> Self {
        Self {
            rule: line.rule.clone(),
            delta: line.delta,
            note: line.note.clone(),
            code: line.rule.clone(),
            params: line.params.clone(),
        }
    }
}

/// Why a profile would not take a release, as a screen can say it in the
/// reader's own language: a stable `rule` and what the sentence needs.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RefusalView {
    pub rule: String,
    pub params: kroma_scene::Params,
}

impl RefusalView {
    pub fn of(rule: &str) -> Self {
        Self {
            rule: rule.to_string(),
            params: kroma_scene::Params::new(),
        }
    }
}

impl From<&kroma_scene::Reject> for RefusalView {
    fn from(reject: &kroma_scene::Reject) -> Self {
        Self {
            rule: reject.rule.clone(),
            params: reject.params.clone(),
        }
    }
}

/// A custom format a release matched, and what the profile scores it.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FormatScoreView {
    pub name: String,
    pub score: i32,
}

/// One release from an interactive search, scored (or rejected with the rule
/// that fired). Sorted accepted-first, best score first.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScoredReleaseView {
    pub title: String,
    pub guid: String,
    #[serde(default)]
    pub protocol: String,
    pub indexer_id: String,
    pub indexer_name: String,
    pub size_bytes: Option<u64>,
    pub seeders: Option<u32>,
    pub leechers: Option<u32>,
    pub published_at: Option<String>,
    pub target: String,
    pub season: Option<u32>,
    pub episodes: Option<Vec<u32>>,
    pub score: Option<i32>,
    pub breakdown: Vec<ScoreLineView>,
    pub rejected: Option<String>,
    pub refusal: Option<RefusalView>,
    pub grabbable: bool,
    /// Everything this release covers is already on disk, so grabbing it
    /// replaces files instead of filling a hole. Decided server-side, over the
    /// same scope the grab will use, because it is what the grab acts on.
    pub upgrade: bool,
    pub details_url: Option<String>,
    pub quality: Option<String>,
    pub formats: Vec<FormatScoreView>,
    pub flags: Vec<crate::release_flags::ReleaseFlag>,
    /// What grabbing it does to what the title holds, judged by its profile.
    pub verdict: Option<kroma_scene::Verdict>,
}

/// What one indexer made of a sweep. Every enabled indexer gets a row whether it
/// answered or not: "nothing found" and "the tracker is down" are different
/// answers, and a sweep that only reported the failures read as the second when
/// it was the first.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct IndexerReport {
    pub id: String,
    pub name: String,
    pub found: u32,
    pub error: Option<String>,
    pub elapsed_ms: u64,
}

/// `GET /api/requests/:id/search`.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InteractiveSearchView {
    pub releases: Vec<ScoredReleaseView>,
    pub indexers: Vec<IndexerReport>,
}

/// One release from a free-text manual indexer search. Not scored against a
/// specific target (the admin picks); carries parsed quality + the link to
/// grab it, and the parse hints so the add form can pre-fill.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct ManualReleaseView {
    pub title: String,
    pub guid: String,
    pub protocol: String,
    pub indexer_id: String,
    pub indexer_name: String,
    pub download_url: Option<String>,
    pub size_bytes: Option<u64>,
    pub seeders: Option<u32>,
    pub leechers: Option<u32>,
    pub published_at: Option<String>,
    pub resolution: Option<String>,
    pub codec: Option<String>,
    pub source: Option<String>,
    pub parsed_title: String,
    pub year: Option<u32>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub full_season: bool,
    pub details_url: Option<String>,
}

/// `POST /acquisition/search`.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct ManualSearchView {
    pub releases: Vec<ManualReleaseView>,
    pub indexers: Vec<IndexerReport>,
}

/// `POST /acquisition/search` body. A `season` (with or without an `episode`)
/// turns the sweep into a TV search, so a show is looked up in the tracker's TV
/// categories instead of its movie ones.
#[derive(Debug, Clone, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct ManualSearchBody {
    pub query: String,
    #[serde(default)]
    pub kind: Option<String>,
    #[serde(default)]
    pub season: Option<u32>,
    #[serde(default)]
    pub episode: Option<u32>,
}

/// `POST /acquisition/add` body: grab a magnet / `.torrent` URL (pasted
/// or from a manual search) and import it as `kind` into the right library.
#[derive(Debug, Clone, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct ManualAddBody {
    pub magnet_or_url: String,
    #[serde(default)]
    pub protocol: Option<String>,
    #[serde(default)]
    pub release_title: Option<String>,
    pub kind: String,
    pub title: Option<String>,
    pub year: Option<u32>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub tmdb_id: Option<u64>,
    #[serde(default)]
    pub only_files: Option<Vec<u32>>,
    #[serde(default)]
    pub details_url: Option<String>,
}

/// One file inside an analyzed torrent, with its detected season/episode.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct TorrentFileView {
    pub index: u32,
    pub path: String,
    pub size_bytes: u64,
    pub is_video: bool,
    pub season: Option<u32>,
    pub episode: Option<u32>,
}

/// `POST /acquisition/analyze` the torrent's file list + what it holds,
/// so the admin can pick episodes / confirm the kind before grabbing.
#[derive(Debug, Clone, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct TorrentAnalysis {
    pub kind: String,
    pub seasons: Vec<u32>,
    pub files: Vec<TorrentFileView>,
}

/// `POST /acquisition/analyze` body.
#[derive(Debug, Clone, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeBody {
    pub magnet_or_url: String,
}
