//! `/api/reports` user-submitted problem reports. The reported title is resolved
//! and snapshotted server-side, so a client cannot spoof it.

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, post};
use axum::{Json, Router};

use crate::api::error::lerr_for;
use crate::api::extract::AuthUser;
use crate::api::permission::require;
use crate::api::util::{query, tell};
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::infra::events::ServerEvent;
use crate::model::{
    Audience, CreateReportBody, Kind, MediaItem, NotificationEvent, NotificationSpec,
    NotificationSubject, Permission, Report, ReportEventData, ReportSubjectKind, User,
};
use crate::services::auth::random_token;
use crate::services::jobs::now_ms;
use crate::services::scan::short_hash;
use crate::state::SharedState;

const MAX_MESSAGE: usize = 2000;

pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/reports", post(create))
        .route("/reports/mine", get(list_mine))
}

fn subject_label(item: &MediaItem) -> String {
    if item.kind == Kind::Episode {
        let show = item.show_title.as_deref().unwrap_or(item.title.as_str());
        if let (Some(s), Some(e)) = (item.season, item.episode) {
            let ep = item.episode_title.as_deref().unwrap_or(item.title.as_str());
            return format!("{show} S{s:02}E{e:02} - {ep}");
        }
    }
    item.title.clone()
}

/// The subject title is resolved from the catalog (404 when unknown), never
/// trusted from the client.
pub async fn create(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Json(body): Json<CreateReportBody>,
) -> Result<Response, Response> {
    require(&viewer.user, Permission::Playback)?;
    visibility::gate(&state, &viewer, reported_title(&body)).await?;
    let reporter = viewer.user.id.clone();
    let filed = query(&state.db, move |pool| file(&pool, body, reporter)).await?;
    let Some(report) = filed else {
        return Err(lerr_for(
            &viewer.user,
            StatusCode::NOT_FOUND,
            "error.itemNotFound",
        ));
    };
    announce(&state, &report);
    let managers = Audience::permission(Permission::ReportsManage);
    tell(&state, managers, submitted(&report, &viewer.user)).await;
    Ok(Json(report).into_response())
}

fn reported_title(body: &CreateReportBody) -> Title<'_> {
    match body.subject_kind {
        ReportSubjectKind::Show => Title::Show(&body.subject_id),
        ReportSubjectKind::Movie | ReportSubjectKind::Episode => Title::Item(&body.subject_id),
    }
}

fn file(
    pool: &db::Pool,
    body: CreateReportBody,
    reporter: String,
) -> anyhow::Result<Option<Report>> {
    let title = match body.subject_kind {
        ReportSubjectKind::Show => db::show_title(pool, &body.subject_id)?,
        ReportSubjectKind::Movie | ReportSubjectKind::Episode => {
            db::get_item(pool, &body.subject_id)?.map(|item| subject_label(&item))
        }
    };
    let Some(subject_title) = title else {
        return Ok(None);
    };
    let report = db::NewReport {
        id: short_hash(&format!("report|{}|{}", body.subject_id, random_token())),
        subject_kind: body.subject_kind,
        subject_id: body.subject_id,
        subject_title,
        category: body.category,
        message: body.message.and_then(|text| kept_message(&text)),
        reported_by: Some(reporter),
    };
    db::insert_report(pool, &report, now_ms())?;
    let conn = pool.get()?;
    db::get_report(&conn, &report.id).map_err(Into::into)
}

fn kept_message(typed: &str) -> Option<String> {
    let kept: String = typed.trim().chars().take(MAX_MESSAGE).collect();
    (!kept.is_empty()).then_some(kept)
}

fn submitted(report: &Report, reporter: &User) -> NotificationSpec {
    NotificationSpec::new(
        NotificationEvent::ReportSubmitted,
        "notifications.report.submitted.title",
        "notifications.report.submitted.body",
    )
    .param("title", report.subject_title.clone())
    .param("user", reporter.username.clone())
    .subject(NotificationSubject::report(&report.id))
    .actor(&reporter.id)
    .data(&event_data(report))
    .link("/admin/reports")
}

/// Tells every open triage queue what became of `report`.
pub(crate) fn announce(state: &SharedState, report: &Report) {
    state.events.publish(ServerEvent::ReportUpdated {
        id: report.id.clone(),
        status: report.status.as_str().into(),
    });
}

/// What a notification about `report` carries for the client that opens it.
pub(crate) fn event_data(report: &Report) -> ReportEventData {
    ReportEventData {
        report_id: report.id.clone(),
        subject_kind: report.subject_kind,
        subject_id: report.subject_id.clone(),
        status: report.status,
    }
}

pub async fn list_mine(
    State(state): State<SharedState>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    require(&user, Permission::Playback)?;
    let uid = user.id.clone();
    let reports = query(&state.db, move |pool| {
        let conn = pool.get()?;
        db::list_reports(&conn, Some(&uid)).map_err(Into::into)
    })
    .await?;
    Ok(Json(reports).into_response())
}
