use std::collections::BTreeMap;

use kroma::host::HostCtx;
use kroma::prelude::*;
use serde_json::json;

use crate::access::{RemoteAccess, RemoteStatus};
use crate::direct::{DirectStatus, DIRECT_SETTING};

pub fn routes() -> Routes {
    routes![status, save]
}

#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct RemoteAccessView {
    enabled: bool,
    url: String,
    has_token: bool,
    status: RemoteStatus,
    direct: bool,
    direct_status: DirectStatus,
}

impl RemoteAccessView {
    async fn of(host: &dyn HostCtx, remote: &RemoteAccess) -> Self {
        Self {
            enabled: host.setting_bool("remoteAccess", false),
            url: host
                .setting_str("remoteUrl", "")
                .trim()
                .trim_end_matches('/')
                .to_string(),
            has_token: !host.setting_str("remoteAccessToken", "").trim().is_empty(),
            status: remote.status().await,
            direct: host.setting_bool(DIRECT_SETTING, false),
            direct_status: remote.direct.status(),
        }
    }
}

#[kroma::dto]
pub struct RemoteSettings {
    enabled: bool,
    url: String,
    token: Option<String>,
    direct: Option<bool>,
}

impl RemoteSettings {
    fn patch(&self) -> BTreeMap<String, serde_json::Value> {
        let mut patch = BTreeMap::from([
            ("remoteAccess".to_string(), json!(self.enabled)),
            ("remoteUrl".to_string(), json!(self.url.trim())),
        ]);
        let token = self.token.as_deref().map(str::trim).filter(|t| !t.is_empty());
        if let Some(token) = token {
            patch.insert("remoteAccessToken".to_string(), json!(token));
        }
        if let Some(direct) = self.direct {
            patch.insert(DIRECT_SETTING.to_string(), json!(direct));
        }
        patch
    }
}

#[kroma::get("/remote", requires = "settings.manage")]
async fn status(ctx: Ctx) -> Result<RemoteAccessView> {
    let remote = ctx.state::<RemoteAccess>()?;
    Ok(RemoteAccessView::of(&**ctx, &remote).await)
}

#[kroma::put("/remote", requires = "settings.manage")]
async fn save(ctx: Ctx, settings: RemoteSettings) -> Result<RemoteAccessView> {
    let remote = ctx.state::<RemoteAccess>()?;
    ctx.set_settings(settings.patch());
    remote.reconcile(&**ctx).await;
    Ok(RemoteAccessView::of(&**ctx, &remote).await)
}

#[cfg(test)]
mod tests {
    use kroma::testing::TestApp;

    use crate::test_support::host;
    use crate::RemoteModule;

    use super::*;

    fn admin() -> User {
        User::fixture().with(Permission::SettingsManage)
    }

    #[tokio::test]
    async fn reports_the_config_without_the_token() {
        let host = host()
            .with_setting("remoteUrl", json!("https://kroma.example.com/"))
            .with_setting("remoteAccessToken", json!("secret"));
        let app = TestApp::with_host(RemoteModule, host).signed_in(admin());

        let response = app.get("/remote").await.expect(200);

        let body: serde_json::Value = response.json();
        assert_eq!(body["enabled"], json!(false));
        assert_eq!(body["url"], json!("https://kroma.example.com"));
        assert_eq!(body["hasToken"], json!(true));
        assert_eq!(body["direct"], json!(false));
        assert_eq!(body["directStatus"]["state"], json!("off"));
        assert!(!response.text().contains("secret"));
    }

    #[tokio::test]
    async fn refuses_a_request_without_a_session() {
        let app = TestApp::with_host(RemoteModule, host());

        app.anonymous().get("/remote").await.expect(401);
    }

    #[tokio::test]
    async fn refuses_the_settings_to_an_account_that_cannot_manage_them() {
        let app = TestApp::with_host(RemoteModule, host()).signed_in(User::fixture());

        app.get("/remote").await.expect(403);
        app.put("/remote", json!({ "enabled": true })).await.expect(403);
    }

    #[tokio::test]
    async fn saves_the_trimmed_url_and_token() {
        let app = TestApp::with_host(RemoteModule, host()).signed_in(admin());
        let settings =
            json!({ "enabled": false, "url": " https://kroma.example.com ", "token": " abc " });

        let body: serde_json::Value = app.put("/remote", settings).await.expect(200).json();

        let written = app.host().settings_written();
        assert_eq!(written[0]["remoteUrl"], json!("https://kroma.example.com"));
        assert_eq!(written[0]["remoteAccessToken"], json!("abc"));
        assert_eq!(body["hasToken"], json!(true));
    }

    #[tokio::test]
    async fn turns_the_direct_way_in_on_only_when_asked() {
        let app = TestApp::with_host(RemoteModule, host()).signed_in(admin());

        app.put("/remote", json!({ "enabled": false, "url": "" })).await.expect(200);
        app.put("/remote", json!({ "enabled": false, "url": "", "direct": true }))
            .await
            .expect(200);

        let written = app.host().settings_written();
        assert!(!written[0].contains_key("remoteDirect"));
        assert_eq!(written[1]["remoteDirect"], json!(true));
    }

    #[tokio::test]
    async fn keeps_the_stored_token_when_the_new_one_is_blank() {
        let app = TestApp::with_host(RemoteModule, host()).signed_in(admin());

        app.put("/remote", json!({ "enabled": false, "url": "", "token": "  " }))
            .await
            .expect(200);

        assert!(!app.host().settings_written()[0].contains_key("remoteAccessToken"));
    }
}
