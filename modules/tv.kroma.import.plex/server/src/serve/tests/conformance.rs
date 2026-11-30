use std::sync::Arc;

use kroma::points::{
    ForgetAsk, PlaysAsk, StatesAsk, SurveyAsk, TitlesAsk, UnlockAsk, importer,
};
use kroma::testing::conformance;
use kroma_module_sdk::host::testing::StubHost;
use serde::de::DeserializeOwned;
use serde_json::{Value, json};

use super::{OneServerAnswers, routes_reaching};
use crate::test_support::{Household, MACHINE};

fn ask<T: DeserializeOwned>(sign_in: &str, more: Value) -> T {
    let mut ask = json!({ "signIn": sign_in, "server": MACHINE });
    ask.as_object_mut()
        .unwrap()
        .extend(more.as_object().unwrap().clone());
    serde_json::from_value(ask).unwrap()
}

#[tokio::test]
async fn the_routes_answer_the_importer_contract() {
    let (home, sign_in) = Household::signed_in();
    let host = StubHost::with_store(home.pool.clone());
    let app = routes_reaching::<StubHost>(home.web.clone(), Arc::new(OneServerAnswers))
        .with_state(host);

    let report = conformance::<importer::Point>(app)
        .with_ask::<importer::method::Survey>(ask::<SurveyAsk>(&sign_in, json!({})))
        .with_ask::<importer::method::Titles>(ask::<TitlesAsk>(
            &sign_in,
            json!({ "library": "1", "limit": 500 }),
        ))
        .with_ask::<importer::method::States>(ask::<StatesAsk>(
            &sign_in,
            json!({ "library": "1", "user": "7002", "limit": 500 }),
        ))
        .with_ask::<importer::method::Plays>(ask::<PlaysAsk>(&sign_in, json!({ "limit": 500 })))
        .with_ask::<importer::method::Unlock>(ask::<UnlockAsk>(
            &sign_in,
            json!({ "user": "7002", "pin": "4821" }),
        ))
        .with_ask::<importer::method::Forget>(ask::<ForgetAsk>(&sign_in, json!({})))
        .await;

    report.assert();
}
