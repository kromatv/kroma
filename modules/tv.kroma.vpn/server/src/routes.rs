//! The managed WireGuard bridge admin API (`/vpn`), generic over any
//! [`HostCtx`] state. Moved out of the binary so the VPN module owns its whole
//! vertical: status for the downloads-page card, write-only config upload, and a
//! live seal test. Gated on `settings.manage`. The endpoint owns only the
//! WireGuard secret (never returned to clients); the raw `vpnProxyUrl` fallback
//! and the kill-switch toggle live in the Acquisition settings view.

use std::collections::BTreeMap;

use kroma::axum::extract::{Query, State};
use kroma::axum::response::{IntoResponse, Response};
use kroma::host::{blocking, run_blocking, service, AuthUser, HostCtx};
use kroma::prelude::*;
use kroma::Host;
use serde_json::{json, Value};

use crate::port::{engine_bandwidth, Range};
use crate::{wg_configured, SaveVpnBody, SaveVpnResult, Vpn, VpnAdminView, VpnTestResult};

pub fn routes() -> Routes {
    routes![save, test, crate::mullvad::routes::disconnect].merge(
        Router::new()
            .route("/vpn", get(status::<Host>))
            .route("/vpn/bandwidth", get(bandwidth::<Host>))
            .merge(crate::mullvad::routes::routes::<Host>())
            .merge(crate::saved::routes::routes::<Host>()),
    )
}

#[derive(Debug, Default, serde::Deserialize)]
struct RangeParams {
    #[serde(default)]
    range: Option<String>,
}

fn range_of(raw: &str) -> Range {
    serde_json::from_value(json!(raw)).unwrap_or_default()
}

async fn bandwidth<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
    Query(params): Query<RangeParams>,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    let range = range_of(params.range.as_deref().unwrap_or_default());
    let view = blocking(move || Ok(engine_bandwidth(&state, range))).await?;
    Ok(Json(view).into_response())
}

// `GET /vpn`
async fn status<S: HostCtx + Clone + Send + Sync + 'static>(
    State(state): State<S>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    state.require(&user, Permission::SettingsManage)?;
    let vpn = service::<Vpn>(&state);
    let bridge_running = match &vpn {
        Some(vpn) => vpn.running().await,
        None => false,
    };
    let status = crate::port::engine_status(&state);
    if let Some(vpn) = &vpn {
        vpn.remember_exit(status.as_ref().and_then(|status| status.exit_ip.clone()));
    }
    let provider = crate::provider::provider_of(
        &state.data_dir().join("vpn"),
        &state.setting_str("vpnWgConfig", ""),
    );
    let saved = crate::saved::views(
        &state.data_dir().join("vpn"),
        &state.setting_str("vpnWgConfig", ""),
    );
    let view = VpnAdminView {
        provider,
        saved,
        router_slots: crate::saved::ROUTER_SLOTS,
        wg_configured: wg_configured(&state),
        bridge_running,
        local_port: state.setting_i64("vpnLocalPort", 25345).clamp(1, 65535) as u16,
        status,
    };
    Ok(Json(view).into_response())
}

pub(crate) fn unfinished() -> Error {
    Error::new(
        StatusCode::INTERNAL_SERVER_ERROR,
        "the request did not finish",
    )
}

#[kroma::put("/vpn", requires = "settings.manage")]
async fn save(ctx: Ctx, body: SaveVpnBody) -> Result<SaveVpnResult> {
    let mut patch: BTreeMap<String, Value> = BTreeMap::new();
    if let Some(wg) = body.wg_config {
        let held = ctx.data_dir().join("vpn");
        run_blocking(move || crate::mullvad::forget(&held))
            .await
            .map_err(|_| unfinished())?;
        patch.insert("vpnWgConfig".into(), json!(wg.trim()));
    }
    if let Some(port) = body.local_port {
        patch.insert("vpnLocalPort".into(), json!(port));
    }
    if !patch.is_empty() {
        ctx.set_settings(patch);
        if let Ok(vpn) = ctx.state::<Vpn>() {
            vpn.apply(&**ctx).await;
        }
        crate::port::restart_engine(&**ctx);
    }
    Ok(SaveVpnResult::of(&**ctx))
}

#[kroma::post("/vpn/test", requires = "settings.manage")]
async fn test(ctx: Ctx) -> Result<VpnTestResult> {
    kroma::blocking(move || Ok(crate::port::engine_seal_check(&**ctx).into())).await
}

/// Make `config` the tunnel's ("" stops it), then restart the bridge and the
/// engine so the new route applies at once.
pub(crate) async fn bring_up<S: HostCtx + Clone + Send + Sync + 'static>(
    state: &S,
    config: String,
) {
    let mut patch: BTreeMap<String, Value> = BTreeMap::new();
    patch.insert("vpnWgConfig".into(), json!(config));
    state.set_settings(patch);
    if let Some(vpn) = service::<Vpn>(state) {
        vpn.apply(state).await;
    }
    crate::port::restart_engine(state);
}

#[cfg(test)]
mod tests;
