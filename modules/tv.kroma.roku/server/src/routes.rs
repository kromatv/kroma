//! The two faces of this module: the console's device list and installer,
//! and the screens the channel on the box asks for.

use kroma::axum::http::HeaderMap;
use kroma::axum::response::{IntoResponse, Response};
use kroma::host::{bearer_from_headers, json_error, AuthUser};
use kroma::prelude::*;
use serde_json::json;

use crate::address::DeviceAddress;
use crate::core::Core;
use crate::state::{Device, Roku};
use crate::{detail, lan, rows, strings};

pub fn routes() -> Routes {
    routes![status, save_password, scan, add, install, launch].merge(
        Router::new()
            .route("/channel/home", get(home))
            .route("/channel/detail/{kind}/{id}", get(detail)),
    )
}

#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct RokuView {
    server_url: Option<String>,
    has_password: bool,
    devices: Vec<Device>,
}

impl RokuView {
    fn of(roku: &Roku) -> Self {
        Self {
            server_url: lan::server_url(),
            has_password: !roku.password().is_empty(),
            devices: roku.devices(),
        }
    }
}

#[kroma::dto]
pub struct NewDevice {
    ip: String,
}

#[kroma::dto]
pub struct Password {
    password: String,
}

#[kroma::get("/roku", requires = "settings.manage")]
async fn status(ctx: Ctx) -> Result<RokuView> {
    Ok(RokuView::of(&*ctx.state::<Roku>()?))
}

#[kroma::post("/roku/scan", requires = "settings.manage")]
async fn scan(ctx: Ctx) -> Result<RokuView> {
    let roku = ctx.state::<Roku>()?;
    roku.scan().await;
    Ok(RokuView::of(&roku))
}

#[kroma::post("/roku/add", requires = "settings.manage")]
async fn add(ctx: Ctx, device: NewDevice) -> Result<RokuView> {
    let roku = ctx.state::<Roku>()?;
    let address = DeviceAddress::parse(&device.ip)
        .ok_or_else(|| Error::bad_request("not an address on this network"))?;
    roku.add(address)
        .await
        .map_err(|e| Error::new(StatusCode::BAD_GATEWAY, format!("{e:#}")))?;
    Ok(RokuView::of(&roku))
}

#[kroma::put("/roku", requires = "settings.manage")]
async fn save_password(ctx: Ctx, body: Password) -> Result<RokuView> {
    let roku = ctx.state::<Roku>()?;
    roku.set_password(&body.password)?;
    Ok(RokuView::of(&roku))
}

#[kroma::post("/roku/{serial}/install", requires = "settings.manage")]
async fn install(ctx: Ctx, serial: String) -> Result<RokuView> {
    let roku = ctx.state::<Roku>()?;
    if roku.password().is_empty() {
        return Err(Error::bad_request("no developer password"));
    }
    roku.install(&serial, server_url()?).await;
    Ok(RokuView::of(&roku))
}

#[kroma::post("/roku/{serial}/launch", requires = "settings.manage")]
async fn launch(ctx: Ctx, serial: String) -> Result<RokuView> {
    let roku = ctx.state::<Roku>()?;
    roku.launch(&serial, server_url()?).await;
    Ok(RokuView::of(&roku))
}

fn server_url() -> Result<String> {
    lan::server_url().ok_or_else(|| {
        Error::new(
            StatusCode::SERVICE_UNAVAILABLE,
            "no LAN address to hand the box",
        )
    })
}

fn core_for(headers: &HeaderMap) -> Result<Core, Response> {
    let bearer = bearer_from_headers(headers)
        .ok_or_else(|| json_error(StatusCode::UNAUTHORIZED, "missing bearer token"))?;
    Core::from_env(bearer)
        .map_err(|e| json_error(StatusCode::INTERNAL_SERVER_ERROR, &format!("{e:#}")))
}

async fn home(AuthUser(user): AuthUser, headers: HeaderMap) -> Result<Response, Response> {
    let core = core_for(&headers)?;
    let strings = strings::for_user(&user);
    let (continuing, sections) =
        kroma::tokio::join!(core.get_or_null("/continue"), core.get_or_null("/home"));
    let mut screen = rows::home(strings, &continuing, &sections);
    if screen.len() <= 1 {
        let (movies, shows) = kroma::tokio::join!(
            core.get_or_null("/movies?view=card"),
            core.get_or_null("/shows")
        );
        screen.extend(rows::library(strings, &movies, &shows));
    }
    Ok(Json(json!({ "rows": screen })).into_response())
}

async fn resume_ms(core: &Core, item_id: &str) -> i64 {
    core.get_or_null(&format!("/progress/{item_id}"))
        .await
        .get("positionMs")
        .and_then(serde_json::Value::as_i64)
        .unwrap_or(0)
}

async fn detail(
    AuthUser(user): AuthUser,
    headers: HeaderMap,
    Path((kind, id)): Path<(String, String)>,
) -> Result<Response, Response> {
    let core = core_for(&headers)?;
    let strings = strings::for_user(&user);
    let not_found = || json_error(StatusCode::NOT_FOUND, "unknown item");
    let detail = if kind == "show" {
        let show = core
            .get(&format!("/shows/{id}"))
            .await
            .map_err(|_| not_found())?;
        let up_next = core.get_or_null(&format!("/shows/{id}/up-next")).await;
        let resume = match up_next
            .get("item")
            .and_then(|i| i.get("id"))
            .and_then(serde_json::Value::as_str)
        {
            Some(item_id) => resume_ms(&core, item_id).await,
            None => 0,
        };
        detail::show_detail(strings, &show, &up_next, resume)
    } else {
        let item = core
            .get(&format!("/items/{id}"))
            .await
            .map_err(|_| not_found())?;
        let resume = resume_ms(&core, &id).await;
        detail::item_detail(&item, resume)
    };
    Ok(Json(detail).into_response())
}

#[cfg(test)]
mod tests {
    use kroma::axum::body::Body;
    use kroma::axum::http::header::{AUTHORIZATION, CONTENT_TYPE};
    use kroma::axum::http::Request;
    use kroma::testing::{with_state, StubHost};
    use tower::ServiceExt;

    use crate::test_support::user;
    use crate::RokuModule;

    use super::*;

    async fn add_by_hand(ip: &str) -> StatusCode {
        let admin = kroma::domain::User {
            permissions: vec![Permission::SettingsManage],
            ..user(None)
        };
        let host = with_state(&RokuModule, StubHost::new().with_session("tok", admin));
        let request = Request::post("/roku/add")
            .header(AUTHORIZATION, "Bearer tok")
            .header(CONTENT_TYPE, "application/json")
            .body(Body::from(json!({ "ip": ip }).to_string()))
            .unwrap();

        let app = RokuModule
            .routes()
            .with_state(kroma::testing::ctx(host).into());
        app.oneshot(request).await.unwrap().status()
    }

    #[tokio::test]
    async fn adding_a_box_by_hand_takes_an_address_on_this_network_and_nothing_else() {
        assert_eq!(add_by_hand("roku.local").await, StatusCode::BAD_REQUEST);
        assert_eq!(
            add_by_hand("attacker.example.com").await,
            StatusCode::BAD_REQUEST
        );
        assert_eq!(add_by_hand("203.0.113.7").await, StatusCode::BAD_REQUEST);
        assert_eq!(add_by_hand("100.64.0.1").await, StatusCode::BAD_REQUEST);
        assert_eq!(add_by_hand("").await, StatusCode::BAD_REQUEST);
    }
}
