//! The library folder picker: the browseable sub-directories under the volume
//! roots a library may be pointed at.

use std::ffi::OsStr;
use std::fs::DirEntry;
use std::path::{Path, PathBuf};

use axum::extract::Query;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Deserialize;
use serde_json::{json, Value};

use crate::api::admin::{require, user_locale};
use crate::api::error::lerr;
use crate::api::extract::AuthUser;
use crate::model::{Permission, User};
use crate::services::folders::{self, FolderRefusal, volume_roots};

#[cfg(test)]
mod tests;

#[derive(Debug, Deserialize)]
pub struct BrowseQuery {
    #[serde(default)]
    pub path: Option<String>,
}

/// Browseable sub-directories of `path`, as `{ path, parent, entries: [{ name,
/// path }] }`. With no `path`, the roots: Synology `volumeN` dirs, else `/`.
/// Hidden and DSM system folders (`@eaDir`, `#recycle`) are left out.
pub async fn browse_libraries(
    AuthUser(user): AuthUser,
    Query(q): Query<BrowseQuery>,
) -> Result<Response, Response> {
    require(&user, Permission::LibraryManage)?;
    let raw = q.path.unwrap_or_default();
    let browsed = if raw.contains("..") {
        Err(BrowseErr::Forbidden)
    } else {
        tokio::task::spawn_blocking(move || browse_dirs(&raw, volume_roots()))
            .await
            .unwrap_or(Err(BrowseErr::Failed))
    };
    match browsed {
        Ok(body) => Ok(Json(body).into_response()),
        Err(refused) => Err(refused.answer(&user)),
    }
}

enum BrowseErr {
    Forbidden,
    NotFound,
    Failed,
}

impl BrowseErr {
    fn answer(&self, user: &User) -> Response {
        let (status, key) = match self {
            Self::Forbidden => (StatusCode::FORBIDDEN, "error.forbidden"),
            Self::NotFound => (StatusCode::NOT_FOUND, "error.itemNotFound"),
            Self::Failed => (StatusCode::INTERNAL_SERVER_ERROR, "error.internal"),
        };
        lerr(user_locale(user), status, key)
    }
}

fn browse_dirs(raw: &str, roots: Vec<PathBuf>) -> Result<Value, BrowseErr> {
    let raw = raw.trim();
    if !raw.is_empty() {
        return browse_picked(raw, &roots);
    }
    let (path, entries) = if roots.is_empty() {
        ("/", read_subdirs(Path::new("/"))?)
    } else {
        ("", to_entries(roots))
    };
    Ok(json!({ "path": path, "parent": Value::Null, "entries": entries }))
}

fn browse_picked(raw: &str, roots: &[PathBuf]) -> Result<Value, BrowseErr> {
    let folder = folders::picked_folder(raw).map_err(|why| match why {
        FolderRefusal::Outside => BrowseErr::Forbidden,
        FolderRefusal::Missing => BrowseErr::NotFound,
    })?;
    let entries = read_subdirs(&folder)?;
    let above = folder.parent().filter(|_| !roots.contains(&folder));
    Ok(json!({
        "path": folder.to_string_lossy(),
        "parent": above.map(Path::to_string_lossy),
        "entries": entries,
    }))
}

fn read_subdirs(dir: &Path) -> Result<Vec<Value>, BrowseErr> {
    let dirs = std::fs::read_dir(dir)
        .map_err(|_| BrowseErr::NotFound)?
        .flatten()
        .filter(|entry| !is_system(&entry.file_name()) && is_folder(entry))
        .map(|entry| entry.path())
        .collect();
    Ok(to_entries(dirs))
}

fn is_folder(entry: &DirEntry) -> bool {
    entry.file_type().is_ok_and(|kind| kind.is_dir()) || entry.path().is_dir()
}

fn is_system(name: &OsStr) -> bool {
    name.to_string_lossy().starts_with(['.', '@', '#'])
}

fn to_entries(mut paths: Vec<PathBuf>) -> Vec<Value> {
    paths.sort_by_key(|p| {
        p.file_name()
            .unwrap_or_default()
            .to_string_lossy()
            .to_lowercase()
    });
    paths
        .iter()
        .map(|p| {
            json!({
                "name": p.file_name().and_then(OsStr::to_str).unwrap_or_default(),
                "path": p.to_string_lossy(),
            })
        })
        .collect()
}
