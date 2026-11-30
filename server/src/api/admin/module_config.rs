//! The settings a module declares under `config`, as the admin console draws
//! them: each one worded in the admin's language, with what it holds, and the
//! save. A secret never leaves the server, only whether one is set.

use std::collections::BTreeMap;
use std::sync::Arc;

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Extension, Json, Router};
use kroma_engine::modules::{ConfigRefusal, ModuleConfig, ModuleWords};
use kroma_module_manifest::ConfigSetting;
use kroma_module_supervisor::Supervisor;
use serde::Serialize;
use serde_json::{Map, Value};

use crate::api::error::{json_error, lerr_with};
use crate::api::extract::AuthUser;
use crate::api::util::blocking;
use crate::model::Permission;
use crate::state::SharedState;

/// Paths are relative to the `/api/admin` nest.
pub fn routes() -> Router<SharedState> {
    Router::new().route("/modules/{id}/config", get(read_config).put(save_config))
}

#[derive(Serialize)]
struct ConfigForm {
    fields: Vec<ConfigSetting>,
    values: Map<String, Value>,
    secrets: BTreeMap<String, bool>,
}

struct Declared {
    id: String,
    settings: Vec<ConfigSetting>,
    words: ModuleWords,
}

impl Declared {
    fn config(&self) -> ModuleConfig<'_> {
        ModuleConfig {
            id: &self.id,
            declared: &self.settings,
        }
    }

    fn worded(&self, locale: &str) -> Vec<ConfigSetting> {
        let mut fields = self.settings.clone();
        for field in &mut fields {
            field.field.label = self.words.t(locale, &field.field.label);
            field.help = field.help.as_deref().map(|help| self.words.t(locale, help));
        }
        fields
    }

    fn form(&self, state: &SharedState, locale: &str) -> ConfigForm {
        let config = self.config();
        let mut values = config.values(&state.settings);
        let mut secrets = BTreeMap::new();
        for secret in self.settings.iter().filter(|s| s.is_secret()) {
            values.remove(secret.key());
            secrets.insert(
                secret.key().to_string(),
                config.is_set(&state.settings, secret),
            );
        }
        ConfigForm {
            fields: self.worded(locale),
            values,
            secrets,
        }
    }
}

async fn declared(
    state: &SharedState,
    supervisor: &Arc<Supervisor>,
    id: String,
) -> Result<Declared, Response> {
    let supervisor = supervisor.clone();
    let locales = state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(&id)
        .join("locales");
    let found = blocking(move || {
        let manifest = supervisor
            .installed_manifests()
            .into_iter()
            .find(|m| m.id == id);
        Ok(manifest.map(|m| Declared {
            id: m.id,
            settings: m.config,
            words: ModuleWords::read(&locales),
        }))
    })
    .await?;
    found.ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no such module"))
}

async fn read_config(
    State(state): State<SharedState>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    super::require(&user, Permission::SettingsManage)?;
    let declared = declared(&state, &supervisor, id).await?;
    Ok(Json(declared.form(&state, super::user_locale(&user))).into_response())
}

async fn save_config(
    State(state): State<SharedState>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    AuthUser(user): AuthUser,
    Path(id): Path<String>,
    Json(patch): Json<Map<String, Value>>,
) -> Result<Response, Response> {
    super::require(&user, Permission::SettingsManage)?;
    let locale = super::user_locale(&user);
    let declared = declared(&state, &supervisor, id).await?;
    let saving = state.clone();
    let (saved, declared) = blocking(move || {
        let saved = declared.config().save(&saving.settings, &saving.db, patch);
        Ok((saved, declared))
    })
    .await?;
    saved.map_err(|refusal| refused(locale, refusal))?;
    Ok(Json(declared.form(&state, locale)).into_response())
}

fn refused(locale: &str, refusal: ConfigRefusal) -> Response {
    let (key, setting) = match &refusal {
        ConfigRefusal::Undeclared(setting) => ("admin.modulesSettingUnknown", setting),
        ConfigRefusal::Inadmissible(setting) => ("admin.modulesSettingRefused", setting),
        ConfigRefusal::Unsaved(error) => {
            tracing::error!(%error, "a module's settings did not save");
            return json_error(StatusCode::INTERNAL_SERVER_ERROR, "internal error");
        }
    };
    lerr_with(
        locale,
        StatusCode::BAD_REQUEST,
        key,
        &[("setting", setting)],
    )
}
