//! A file bridge keeps host privileges outside the media server. Only the
//! operator can configure it; API callers supply a release identity, never a
//! command, URL, filesystem path, or container name.
use std::fmt;
use std::path::Path;
use std::sync::Mutex;

use anyhow::{bail, Result};
use serde::{Deserialize, Serialize};

use super::{Channel, Status};
use crate::services::settings::build_info;
use crate::state::SharedState;

mod prepare;

pub(super) use prepare::prepare;

static INSTALL_LOCK: Mutex<()> = Mutex::new(());

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Target {
    pub channel: Channel,
    pub version: String,
    pub build: u64,
}

impl fmt::Display for Target {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{} build {}", self.version, self.build)
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Operation {
    pub id: String,
    pub target: Target,
    pub phase: String,
    pub message: Option<String>,
    pub requested_at: String,
    #[serde(default)]
    pub automatic: bool,
}

impl Operation {
    fn of(target: Target) -> Self {
        Self {
            id: kroma_primitives::random_token(),
            target,
            phase: "backing_up".into(),
            message: None,
            requested_at: kroma_primitives::now_iso8601(),
            automatic: false,
        }
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Installer {
    pub platform: String,
    pub ready: bool,
}

#[derive(Deserialize)]
struct Heartbeat {
    protocol: u8,
    platform: String,
    timestamp: i64,
}

fn read<T: serde::de::DeserializeOwned>(path: &Path) -> Option<T> {
    let file = std::fs::File::open(path).ok()?;
    use std::io::Read;
    serde_json::from_reader(file.take(64 * 1024)).ok()
}

pub(super) fn installer(state: &SharedState) -> Installer {
    let platform = state.config.install.as_str().to_owned();
    let ready = match state.config.update_dir.as_ref() {
        Some(dir) => host_ready(dir, &platform),
        None => super::package::ready(state),
    };
    Installer { platform, ready }
}

fn host_ready(dir: &Path, platform: &str) -> bool {
    let heartbeat = read::<Heartbeat>(&dir.join("heartbeat.json"));
    let now = kroma_primitives::now_secs();
    heartbeat.is_some_and(|h| {
        h.protocol == 1
            && h.platform == platform
            && h.timestamp <= now + 5
            && now - h.timestamp < 90
    })
}

fn running(target: &Target) -> bool {
    let build = build_info();
    build.version == target.version && build.number == target.build
}

fn settled(op: &Operation) -> bool {
    matches!(op.phase.as_str(), "complete" | "failed" | "deferred")
}

pub(super) fn in_progress(state: &SharedState) -> bool {
    operation(state).is_some_and(|op| !settled(&op))
}

pub(super) fn exclusive() -> std::sync::MutexGuard<'static, ()> {
    INSTALL_LOCK
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner)
}

fn stored(state: &SharedState) -> Option<Operation> {
    serde_json::from_value(state.settings.get(super::OPERATION_KEY)).ok()
}

pub(super) fn operation(state: &SharedState) -> Option<Operation> {
    let mut op = match state.config.update_dir.as_ref() {
        Some(dir) => {
            let request = stored(state).or_else(|| read(&dir.join("request.json")))?;
            read::<Operation>(&dir.join("result.json"))
                .filter(|result| result.id == request.id)
                .unwrap_or(request)
        }
        None => stored(state)?,
    };
    if running(&op.target) {
        op.phase = "complete".into();
        op.message = None;
    }
    Some(op)
}

/// Startup recovery for work this server owned when it stopped. Once a request
/// reaches a host bridge, only the independently supervised updater reconciles it.
pub fn recover(state: &SharedState) -> Result<()> {
    if let Some(dir) = state.config.self_update_dir.as_deref() {
        super::trial::forget(dir);
    }
    let unsettled = stored(state).filter(|op| !settled(op) && !running(&op.target));
    let Some(mut op) = unsettled else {
        return Ok(());
    };
    let Some(message) = gave_back(state, &op).or_else(|| interrupted(state, &op)) else {
        return Ok(());
    };
    op.phase = "failed".into();
    op.message = Some(message);
    save_operation(state, &op)
}

fn gave_back(state: &SharedState, op: &Operation) -> Option<String> {
    let dir = state.config.self_update_dir.as_deref()?;
    super::trial::word_of(dir, &op.target)
}

fn interrupted(state: &SharedState, op: &Operation) -> Option<String> {
    let message = match state.config.update_dir.as_deref() {
        Some(dir) => (!handed_over(dir, op)).then_some(
            "The server restarted before the update was handed to the host. Try again.",
        ),
        None if op.phase == "restarting" => Some(
            "The server restarted on its previous build. Try again, or install the package from Package Center.",
        ),
        None => Some("The server restarted before the update was ready. Try again."),
    };
    message.map(Into::into)
}

fn handed_over(dir: &Path, op: &Operation) -> bool {
    match op.phase.as_str() {
        "backing_up" => false,
        "queued" => {
            read::<Operation>(&dir.join("request.json")).is_some_and(|sent| sent.id == op.id)
        }
        _ => true,
    }
}

/// Recheck the feed before accepting the exact release the owner reviewed.
/// A single durable request survives server replacement and repeated clicks.
pub fn install(state: &SharedState, target: Target) -> Result<Status> {
    let _guard = exclusive();
    refuse_unless_free(state)?;
    let status = verified(state)?;
    if !still_offered(&status, &target) {
        bail!("The available release changed. Refresh before updating.");
    }
    carry_out(state, Operation::of(target))
}

/// Automation: only a published, healthy-feed release, a ready installer, and
/// no live playback (including paused players). Failed releases require a
/// manual retry instead of repeatedly backing up/restarting unattended.
pub fn install_automatically(state: &SharedState) -> Result<Option<Status>> {
    let Some(target) = unattended_target(state) else {
        return Ok(None);
    };
    let _guard = exclusive();
    refuse_unless_free(state)?;
    if !unattended_now(state) {
        return Ok(Some(super::status(state)));
    }
    let status = verified(state)?;
    if !still_offered(&status, &target) {
        return Ok(Some(status));
    }
    let op = Operation {
        automatic: true,
        ..Operation::of(target)
    };
    carry_out(state, op).map(Some)
}

fn unattended_target(state: &SharedState) -> Option<Target> {
    let shown = super::status(state);
    let offered = shown.available && shown.error.is_none();
    if !offered || !shown.installer.ready || !unattended_now(state) {
        return None;
    }
    let latest = shown.latest?;
    let target = Target {
        channel: shown.channel,
        version: latest.version,
        build: latest.build.filter(|build| *build > 0)?,
    };
    let last = shown.operation;
    let may_go =
        last.is_none_or(|op| settled(&op) && !(op.phase == "failed" && op.target == target));
    may_go.then_some(target)
}

fn unattended_now(state: &SharedState) -> bool {
    super::auto_install(state) && state.playback.list().is_empty()
}

pub(super) fn save_operation(state: &SharedState, op: &Operation) -> Result<()> {
    state
        .settings
        .set_internal(&state.db, super::OPERATION_KEY, serde_json::to_value(op)?)
}

pub(super) fn idle_for(state: &SharedState, op: &Operation) -> bool {
    !op.automatic || unattended_now(state)
}

fn refuse_unless_free(state: &SharedState) -> Result<()> {
    if !installer(state).ready {
        bail!("The host updater is offline or has not been configured.");
    }
    if in_progress(state) {
        bail!("An update is already in progress.");
    }
    Ok(())
}

fn verified(state: &SharedState) -> Result<Status> {
    let status = super::check(state)?;
    if status.error.is_some() {
        bail!("The release could not be verified. Check for updates and try again.");
    }
    Ok(status)
}

fn carry_out(state: &SharedState, mut op: Operation) -> Result<Status> {
    save_operation(state, &op)?;
    if let Err(error) = prepare(state, &mut op) {
        op.phase = "failed".into();
        op.message = Some(format!("The update could not be prepared: {error}"));
        save_operation(state, &op)?;
        return Err(error);
    }
    Ok(super::status(state))
}

fn still_offered(status: &Status, target: &Target) -> bool {
    let matches = status.latest.as_ref().is_some_and(|latest| {
        latest.version == target.version && latest.build == Some(target.build)
    });
    status.available && status.channel == target.channel && matches && target.build != 0
}
