//! The admin module Store's routes over [`kroma_module_store`]. Admin-gated
//! (`settings.manage`); installing native code is an admin-trust action.

mod uninstall;

use std::sync::Arc;

use axum::body::Bytes;
use axum::extract::{DefaultBodyLimit, Path, Query, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{delete, get, post};
use axum::{Extension, Json, Router};
use kroma_module_store::catalog::{self, Registries};
use kroma_module_store::{
    inspection, install, plan, preview, registries, update, versions, Wanted,
};
use kroma_module_supervisor::{Age, DataTooNew, Supervisor};
use serde_json::{json, Value};

use crate::api::permission::SettingsManager;
use crate::state::SharedState;

// One ceiling for both install paths: the supervisor applies it to a URL fetch.
const MAX_BUNDLE_BYTES: usize = kroma_module_supervisor::MAX_BUNDLE_BYTES as usize;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route(
            "/store/install",
            post(install_upload).layer(DefaultBodyLimit::max(MAX_BUNDLE_BYTES)),
        )
        .route(
            "/store/inspect",
            post(inspect_upload).layer(DefaultBodyLimit::max(MAX_BUNDLE_BYTES)),
        )
        .route("/store/install-url", post(install_url))
        .route("/store/install-id", post(install_id))
        .route("/store/plan", post(plan))
        .route("/store/update", post(update))
        .route("/store/registry-preview", post(registry_preview))
        .route("/store/catalog", get(catalog_view))
        .route("/store/{id}", delete(uninstall::uninstall))
        .route("/store/{id}/versions", get(versions_of))
}

#[derive(serde::Deserialize)]
struct InstallUrl {
    url: String,
    // Verified before install when given; omitted means unverified.
    sha256: Option<String>,
}

async fn install_url(
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    Json(body): Json<InstallUrl>,
) -> Result<Response, Response> {
    let bytes = sup
        .download_artifact(&body.url, body.sha256.as_deref(), &|_, _| {})
        .await
        .map_err(|e| bad(&format!("install failed: {e:#}")))?;
    let manifest = install_from_url(sup, bytes, body.url).await?;
    Ok(installed_json(&manifest).into_response())
}

// Unpack + spawn is blocking; keep it off the async runtime.
async fn install_from_url(
    sup: Arc<Supervisor>,
    bytes: Vec<u8>,
    url: String,
) -> Result<kroma_module_manifest::ModuleManifest, Response> {
    tokio::task::spawn_blocking(move || {
        sup.install(
            &bytes,
            None,
            kroma_module_supervisor::Source::by_hand(Some(&url)),
        )
    })
    .await
    .map_err(|_| bad("install task panicked"))?
    .map_err(|e| bad(&format!("install failed: {e:#}")))
}

async fn install_id(
    State(state): State<SharedState>,
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    Json(body): Json<Wanted>,
) -> Result<Response, Response> {
    let report = install::install_with_deps(&state, &sup, &body)
        .await
        .map_err(|e| refused(&e))?;
    Ok(Json(report).into_response())
}

// An earlier version that cannot read the module's data is told apart, so the
// UI asks before it is sent again with `rewindsData`.
fn refused(why: &anyhow::Error) -> Response {
    let Some(data) = why.downcast_ref::<DataTooNew>() else {
        return bad(&format!("install failed: {why:#}"));
    };
    let body = json!({
        "error": data.to_string(),
        "kind": "data",
        "id": data.id,
        "copiedAt": data.copied_at,
    });
    (StatusCode::CONFLICT, Json(body)).into_response()
}

// The dry-run behind the install dialog: what installing `id` would pull
// (dependencies first) and which optional dependencies could ride along.
async fn plan(
    State(state): State<SharedState>,
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    Json(body): Json<Wanted>,
) -> Result<Response, Response> {
    let view = plan::plan_view(&state, &sup, &body)
        .await
        .map_err(|e| bad(&format!("{e:#}")))?;
    Ok(Json(view).into_response())
}

async fn versions_of(
    (State(state), Extension(sup)): (State<SharedState>, Extension<Arc<Supervisor>>),
    _: SettingsManager,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    let view = versions::versions_view(&state, &sup, &id)
        .await
        .map_err(|e| bad(&format!("{e:#}")))?;
    Ok(Json(view).into_response())
}

#[derive(serde::Deserialize, Default)]
struct UpdateBody {
    // Restrict the batch to these module ids; absent means every outdated one.
    ids: Option<Vec<String>>,
}

async fn update(
    State(state): State<SharedState>,
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    Json(body): Json<UpdateBody>,
) -> Result<Response, Response> {
    let outcome = update::update_all(&state, &sup, body.ids.as_deref())
        .await
        .map_err(|e| bad(&format!("update failed: {e:#}")))?;
    Ok(Json(outcome).into_response())
}

#[derive(serde::Deserialize)]
struct PreviewBody {
    url: String,
}

// Read before it is added, so the form shows what the catalog serves, or why it cannot be read.
async fn registry_preview(
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    Json(body): Json<PreviewBody>,
) -> Result<Response, Response> {
    let url = registry_address(&body.url).map_err(bad)?;
    Ok(Json(preview::preview(&sup, url).await).into_response())
}

fn registry_address(typed: &str) -> Result<&str, &'static str> {
    let url = typed.trim();
    if url.len() > 512 {
        return Err("the URL is too long");
    }
    if !url.starts_with("https://") {
        return Err("a registry URL must be https");
    }
    Ok(url)
}

// Drawn from what each registry said last, and read again behind the answer. A registry that is out
// of reach fails on its own row in `registries`, so the rest of the catalog stays usable.
async fn catalog_view(
    State(state): State<SharedState>,
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
) -> Result<Response, Response> {
    let fetched = registries::fetch_all(&state, Registries::new(&sup, Age::Kept)).await;
    registries::read_again_behind(&state, &sup);
    Ok(Json(catalog::enriched(&state, &sup, &fetched)).into_response())
}

#[derive(serde::Deserialize)]
struct Upload {
    #[serde(default)]
    dev: bool,
}

// The manual escape hatch: no registry, no checksum to verify against - the
// upload IS the source.
async fn install_upload(
    Extension(sup): Extension<Arc<Supervisor>>,
    (_, Query(upload)): (SettingsManager, Query<Upload>),
    body: Bytes,
) -> Result<Response, Response> {
    if body.is_empty() {
        return Err(bad("empty bundle"));
    }
    // Unpack + spawn is blocking; keep it off the async runtime.
    let manifest = tokio::task::spawn_blocking(move || {
        sup.install(
            &body,
            None,
            kroma_module_supervisor::Source {
                dev: upload.dev,
                ..kroma_module_supervisor::Source::by_hand(None)
            },
        )
    })
    .await
    .map_err(|_| bad("install task panicked"))?
    .map_err(|e| bad(&format!("install failed: {e:#}")))?;
    Ok(installed_json(&manifest).into_response())
}

// Read before the upload is installed, so the operator accepts what it declares.
async fn inspect_upload(
    Extension(sup): Extension<Arc<Supervisor>>,
    _: SettingsManager,
    body: Bytes,
) -> Result<Response, Response> {
    if body.is_empty() {
        return Err(bad("empty bundle"));
    }
    let inspected = {
        let sup = sup.clone();
        tokio::task::spawn_blocking(move || sup.inspect(&body))
    };
    let bundle = inspected
        .await
        .map_err(|_| bad("inspect task panicked"))?
        .map_err(|e| bad(&format!("inspect failed: {e:#}")))?;
    let installed = sup
        .installed_manifests()
        .into_iter()
        .find(|m| m.id == bundle.manifest.id);
    Ok(Json(inspection::shown(&bundle, installed.as_ref())).into_response())
}

fn installed_json(manifest: &kroma_module_manifest::ModuleManifest) -> Json<Value> {
    Json(install::installed_row(manifest, None))
}

fn bad(msg: &str) -> Response {
    (StatusCode::BAD_REQUEST, msg.to_string()).into_response()
}

#[cfg(test)]
mod tests {
    use serde_json::Value;

    use super::*;

    async fn body_of(answer: Response) -> Value {
        let bytes = axum::body::to_bytes(answer.into_body(), 4096).await.unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn an_earlier_version_that_cannot_read_the_data_is_told_apart_from_a_failure() {
        let too_new = DataTooNew {
            id: "tv.x.notes".into(),
            copied_at: Some(1_790_000_000),
        };

        let answer = refused(&anyhow::Error::new(too_new).context("installing 'tv.x.notes' failed"));

        assert_eq!(answer.status(), StatusCode::CONFLICT);
        let body = body_of(answer).await;
        assert_eq!(
            [&body["kind"], &body["id"], &body["copiedAt"]],
            [&json!("data"), &json!("tv.x.notes"), &json!(1_790_000_000)]
        );
    }

    #[test]
    fn any_other_failure_is_a_refusal_in_its_own_words() {
        let answer = refused(&anyhow::anyhow!("the disk is full"));

        assert_eq!(answer.status(), StatusCode::BAD_REQUEST);
    }
}
