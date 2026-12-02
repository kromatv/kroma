//! The actions running modules add to the core's menus, which the core draws
//! on every device and runs by calling the module's own route.
//!
//! - `GET /api/ui/actions` → `{ actions }`, every action the viewer may run,
//!   its label in the viewer's language. A kids profile has none.
//! - `POST /api/ui/actions/{module}/{id}` with `{ slot, kind, id }` → what the
//!   client does next: `{ kind: "notice", text }`, `{ kind: "open", to }` or
//!   `{ kind: "refresh" }`. 404 for an action no running module declares in
//!   that slot or a title the viewer cannot see, 403 without the permission
//!   the action requires, 422 for a title of a kind it does not run on, 502
//!   when the module fails.

use std::sync::Arc;

use axum::extract::{DefaultBodyLimit, Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::Response;
use axum::routing::{get, post};
use axum::{Extension, Json, Router};
use kroma_engine::services::notify::types::{Wording, module_catalogs};
use kroma_module_manifest::{UiAction, UiWhen};
use kroma_module_supervisor::{Endpoint, JsonPost, ModuleActions, Supervisor, post_json};
use kroma_module_wire::{ActionCall, ActionNotice, ActionResult, TitleKind};
use serde::Serialize;
use serde_json::Value;

use crate::api::accounts::{kept_from_kids, wears_kids};
use crate::api::error::{json_error, lerr};
use crate::api::extract::AuthUser;
use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title, Viewer};
use crate::db;
use crate::i18n;
use crate::model::{Kind, Permission, User};
use crate::state::SharedState;

const MAX_CALL_BYTES: usize = 4 * 1024;
const KIND_REFUSED: &str = "this action does not run on this kind of title";

pub fn routes(state: &SharedState) -> Router<SharedState> {
    let run_route = Router::new().route(
        "/ui/actions/{module}/{id}",
        post(run).layer(DefaultBodyLimit::max(MAX_CALL_BYTES)),
    );
    Router::new()
        .route("/ui/actions", get(list))
        .merge(kept_from_kids(state, run_route))
}

#[derive(Serialize)]
struct Listed {
    actions: Vec<ContributedAction>,
}

#[derive(Serialize)]
struct ContributedAction {
    module: String,
    id: String,
    slot: String,
    label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    icon: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    when: Option<UiWhen>,
}

#[derive(Debug, PartialEq, Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum ActionOutcome {
    Notice { text: String },
    Open { to: String },
    Refresh,
}

struct Found {
    module_id: String,
    endpoint: Endpoint,
    action: UiAction,
    catalogs: Vec<(String, String)>,
}

async fn list(
    State(state): State<SharedState>,
    Extension(sup): Extension<Arc<Supervisor>>,
    AuthUser(user): AuthUser,
) -> Result<Json<Listed>, Response> {
    if wears_kids(&state, &user).await? {
        return Ok(Json(Listed {
            actions: Vec::new(),
        }));
    }
    let actions = sup
        .ui_actions()
        .iter()
        .filter(|module| sup.endpoint_of(&module.module_id).is_some())
        .flat_map(|module| contributed(module, &user))
        .collect();
    Ok(Json(Listed { actions }))
}

fn contributed(module: &ModuleActions, user: &User) -> Vec<ContributedAction> {
    let catalogs = module_catalogs(&module.module_id, &module.catalogs);
    let wording = Wording::of(catalogs.as_ref());
    let locale = i18n::user_locale(user);
    module
        .actions
        .iter()
        .filter(|action| may_run(user, action))
        .map(|action| ContributedAction {
            module: module.module_id.clone(),
            id: action.id.clone(),
            slot: action.slot.clone(),
            label: wording.t(locale, &action.label, &[]),
            icon: action.icon.clone(),
            when: action.when.clone(),
        })
        .collect()
}

fn may_run(user: &User, action: &UiAction) -> bool {
    action
        .requires
        .as_deref()
        .is_none_or(|name| Permission::parse(name).is_some_and(|granted| user.can(granted)))
}

async fn run(
    (State(state), Extension(sup)): (State<SharedState>, Extension<Arc<Supervisor>>),
    (AuthViewer(viewer), Path(named), headers): (AuthViewer, Path<(String, String)>, HeaderMap),
    Json(call): Json<ActionCall>,
) -> Result<Json<ActionOutcome>, Response> {
    let locale = i18n::user_locale(&viewer.user);
    let found = declared(&sup, &named, &call.slot)
        .ok_or_else(|| lerr(locale, StatusCode::NOT_FOUND, "error.moduleDisabled"))?;
    if !may_run(&viewer.user, &found.action) {
        return Err(lerr(
            locale,
            StatusCode::FORBIDDEN,
            "error.permissionDenied",
        ));
    }
    if !found.action.admits(call.kind)
        || seen_kind(&state, &viewer, &call).await? != Some(call.kind)
    {
        return Err(json_error(StatusCode::UNPROCESSABLE_ENTITY, KIND_REFUSED));
    }
    let answer = ask(&found, &headers, &call).await;
    let catalogs = module_catalogs(&found.module_id, &found.catalogs);
    answer
        .and_then(|answer| outcome(answer, &Wording::of(catalogs.as_ref()), locale))
        .map(Json)
        .ok_or_else(|| lerr(locale, StatusCode::BAD_GATEWAY, "error.moduleFailed"))
}

async fn ask(found: &Found, headers: &HeaderMap, call: &ActionCall) -> Option<ActionResult> {
    let post = JsonPost {
        path: &found.action.call,
        headers,
        body: call,
    };
    post_json(&found.endpoint, post)
        .await
        .inspect_err(|error| {
            tracing::warn!(module = %found.module_id, error = %format!("{error:#}"), "a module action failed");
        })
        .ok()
}

fn declared(sup: &Supervisor, (module, id): &(String, String), slot: &str) -> Option<Found> {
    let endpoint = sup.endpoint_of(module)?;
    let declaring = sup.ui_actions();
    let actions = declaring.iter().find(|m| &m.module_id == module)?;
    let action = actions
        .actions
        .iter()
        .find(|action| &action.id == id && action.slot == slot)?;
    Some(Found {
        module_id: module.clone(),
        endpoint,
        action: action.clone(),
        catalogs: actions.catalogs.clone(),
    })
}

async fn seen_kind(
    state: &SharedState,
    viewer: &Viewer,
    call: &ActionCall,
) -> Result<Option<TitleKind>, Response> {
    if call.kind == TitleKind::Show {
        visibility::gate(state, viewer, Title::Show(&call.id)).await?;
        let id = call.id.clone();
        let held = query(&state.db, move |pool| db::show_title(&pool, &id)).await?;
        return held
            .map(|_| Some(TitleKind::Show))
            .ok_or_else(visibility::out_of_scope);
    }
    let item = visibility::item_in_scope(state, viewer, call.id.clone())
        .await
        .ok_or_else(visibility::out_of_scope)?;
    Ok(title_kind(item.kind))
}

fn title_kind(kind: Kind) -> Option<TitleKind> {
    match kind {
        Kind::Movie => Some(TitleKind::Movie),
        Kind::Episode => Some(TitleKind::Episode),
        Kind::Video => None,
    }
}

fn outcome(answer: ActionResult, wording: &Wording<'_>, locale: &str) -> Option<ActionOutcome> {
    match answer {
        ActionResult::Notice(notice) => Some(ActionOutcome::Notice {
            text: notice_text(&notice, wording, locale),
        }),
        ActionResult::Open(to) => is_app_path(&to).then_some(ActionOutcome::Open { to }),
        ActionResult::Refresh => Some(ActionOutcome::Refresh),
    }
}

fn notice_text(notice: &ActionNotice, wording: &Wording<'_>, locale: &str) -> String {
    let values: Vec<(&str, String)> = notice
        .params
        .iter()
        .map(|(name, value)| (name.as_str(), plain(value)))
        .collect();
    let vars: Vec<(&str, &str)> = values
        .iter()
        .map(|(name, value)| (*name, value.as_str()))
        .collect();
    wording.t(locale, &notice.key, &vars)
}

fn plain(value: &Value) -> String {
    match value {
        Value::String(text) => text.clone(),
        Value::Null => String::new(),
        other => other.to_string(),
    }
}

fn is_app_path(to: &str) -> bool {
    to.starts_with('/') && !matches!(to.as_bytes().get(1), Some(b'/' | b'\\'))
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn core_words() -> Wording<'static> {
        Wording::of(None)
    }

    #[test]
    fn an_open_answer_to_a_path_of_the_app_is_passed_on() {
        let answer = ActionResult::open("/movies/m1");

        let sent = outcome(answer, &core_words(), "en");

        assert_eq!(
            sent,
            Some(ActionOutcome::Open {
                to: "/movies/m1".into()
            })
        );
    }

    #[test]
    fn an_open_answer_that_leaves_the_app_is_not_an_outcome() {
        let leaving = [
            "https://elsewhere.example",
            "//elsewhere.example",
            "/\\elsewhere.example",
            "movies",
        ];

        let sent: Vec<Option<ActionOutcome>> = leaving
            .into_iter()
            .map(|to| outcome(ActionResult::open(to), &core_words(), "en"))
            .collect();

        assert_eq!(sent, [None, None, None, None]);
    }

    #[test]
    fn a_refresh_answer_is_a_refresh_outcome() {
        let sent = outcome(ActionResult::refresh(), &core_words(), "en");

        assert_eq!(
            serde_json::to_value(sent).unwrap(),
            json!({ "kind": "refresh" })
        );
    }

    #[test]
    fn every_kind_of_value_reads_as_plain_text() {
        let values = [json!("Dune"), json!(3), json!(true), json!(null)];

        let read: Vec<String> = values.iter().map(plain).collect();

        assert_eq!(read, ["Dune", "3", "true", ""]);
    }

    #[test]
    fn a_video_is_no_kind_an_action_runs_on() {
        let kinds = [Kind::Movie, Kind::Episode, Kind::Video];

        let read: Vec<Option<TitleKind>> = kinds.into_iter().map(title_kind).collect();

        assert_eq!(
            read,
            [Some(TitleKind::Movie), Some(TitleKind::Episode), None]
        );
    }
}
