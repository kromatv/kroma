use kroma::points::{ForgetAsk, PlaysAsk, StatesAsk, SurveyAsk, TitlesAsk};
use kroma::testing::conformance;
use kroma::Host;
use serde::de::DeserializeOwned;

use super::*;

struct NoServerAnswers;

impl Lan for NoServerAnswers {
    fn ask(
        &self,
        _to: std::net::SocketAddr,
        _message: &[u8],
        _wait: std::time::Duration,
    ) -> std::io::Result<Vec<kroma_lan_probe::Answer>> {
        Ok(Vec::new())
    }
}

fn ask<T: DeserializeOwned>(sign_in: &str, more: Value) -> T {
    let mut ask = json!({ "signIn": sign_in, "server": SERVER });
    ask.as_object_mut()
        .unwrap()
        .extend(more.as_object().unwrap().clone());
    serde_json::from_value(ask).unwrap()
}

#[kroma::test]
async fn the_module_answers_the_importer_contract() {
    let jellyfin = Arc::new(household());
    let reader = Reader::reaching(jellyfin.clone(), Arc::new(NoServerAnswers), &JELLYFIN);
    let app = TestApp::new(Over(reader.clone()));
    let form =
        json!({ "fields": { "url": ADDRESS, "username": "sam", "password": jellyfin.password() } });
    let (_, connected) = post(&app, "connect", &form).await;
    let sign_in = connected["Ok"]["signIn"].as_str().unwrap().to_owned();

    let stated = importer::provide(reader).with_state(Host::from(app.ctx()));

    let report = conformance::<importer::Point>(stated)
        .with_ask::<importer::method::Survey>(ask::<SurveyAsk>(&sign_in, json!({})))
        .with_ask::<importer::method::Titles>(ask::<TitlesAsk>(
            &sign_in,
            json!({ "library": FILMS, "limit": 500 }),
        ))
        .with_ask::<importer::method::States>(ask::<StatesAsk>(
            &sign_in,
            json!({ "library": FILMS, "user": ANA, "limit": 500 }),
        ))
        .with_ask::<importer::method::Plays>(ask::<PlaysAsk>(&sign_in, json!({ "limit": 500 })))
        .with_ask::<importer::method::Forget>(ask::<ForgetAsk>(&sign_in, json!({})))
        .await;

    report.assert();
}
