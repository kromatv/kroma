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
    let bearer = bearer_from_headers(headers).unwrap_or_default();
    Core::on(lan::core_port(), bearer)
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
    use kroma::testing::TestApp;
    use serde_json::Value;

    use crate::test_support::{a_box, a_core, episode, movie, show, INFO};
    use crate::RokuModule;

    use super::*;

    fn console() -> TestApp {
        TestApp::new(RokuModule).signed_in(User::fixture().with(Permission::SettingsManage))
    }

    #[tokio::test]
    async fn adding_a_box_by_hand_takes_an_address_on_this_network_and_nothing_else() {
        a_box("192.168.8.1", |_| (200, INFO));
        a_box("192.168.8.2", |_| (500, ""));
        let app = console();
        let refused = [
            ("roku.local", 400),
            ("attacker.example.com", 400),
            ("203.0.113.7", 400),
            ("100.64.0.1", 400),
            ("", 400),
            ("192.168.8.2", 502),
        ];

        for (ip, status) in refused {
            app.post("/roku/add", json!({ "ip": ip }))
                .await
                .expect(status);
        }
        let added = app.post("/roku/add", json!({ "ip": "192.168.8.1" })).await;

        let view: Value = added.expect(200).json();
        assert_eq!(view["devices"][0]["ip"], "192.168.8.1");
    }

    #[tokio::test]
    async fn the_channel_is_sent_once_there_is_a_password_and_an_address_to_give() {
        let app = console();

        let without_password = app.post("/roku/A1/install", ()).await.status();
        let saved = app.put("/roku", json!({ "password": "hunter2" })).await;
        let without_address = app.post("/roku/A1/install", ()).await.status();
        let launched = app.post("/roku/A1/launch", ()).await.status();
        let seen: Value = app.post("/roku/scan", ()).await.expect(200).json();

        assert_eq!(saved.expect(200).json::<Value>()["hasPassword"], true);
        assert_eq!(without_password, 400);
        assert_eq!([without_address, launched], [503, 503]);
        assert_eq!(seen, app.get("/roku").await.json::<Value>());
    }

    fn catalog(path: &str) -> Value {
        match path {
            "/continue" => json!([{ "positionMs": 1, "durationMs": 4, "item": episode() }]),
            "/movies" => json!([movie()]),
            "/shows" => json!([show()]),
            "/shows/s1" => json!({ "show": show(), "seasons": [] }),
            "/shows/s2" => json!({ "show": show() }),
            "/shows/s1/up-next" => json!({ "item": episode() }),
            "/items/m1" => movie(),
            "/progress/e3" => json!({ "positionMs": 9000 }),
            _ => Value::Null,
        }
    }

    #[tokio::test]
    async fn the_channel_draws_what_the_core_answers_that_account() {
        let app = TestApp::new(RokuModule).signed_in(User::fixture());
        app.get("/channel/home").await.expect(500);
        a_core(catalog);

        let home: Value = app.get("/channel/home").await.expect(200).json();
        let film: Value = app.get("/channel/detail/movie/m1").await.json();
        let next: Value = app.get("/channel/detail/show/s1").await.json();
        let unwatched: Value = app.get("/channel/detail/show/s2").await.json();

        let titles: Vec<&Value> = home["rows"]
            .as_array()
            .unwrap()
            .iter()
            .map(|row| &row["tiles"][0]["title"])
            .collect();
        assert_eq!(titles, ["Andor", "Dune", "Andor"]);
        assert_eq!(film["play"]["resumeMs"], 0);
        assert_eq!(next["play"]["resumeMs"], 9000);
        assert_eq!(unwatched["play"], Value::Null);
        for unknown in ["movie/ghost", "show/ghost"] {
            app.get(&format!("/channel/detail/{unknown}"))
                .await
                .expect(404);
        }
        a_core(|_| {
            let films =
                json!({ "title": "Films", "items": [{ "type": "movie", "item": movie() }] });
            json!([films, films])
        });
        let curated: Value = app.get("/channel/home").await.json();
        assert_eq!(curated["rows"].as_array().unwrap().len(), 2);
    }
}
