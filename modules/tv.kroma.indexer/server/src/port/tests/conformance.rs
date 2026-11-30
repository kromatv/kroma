use kroma::testing::conformance;

use super::{host_with, stated};
use crate::contract::{db, engine, search, torrent_fetch};

fn app() -> kroma::axum::Router {
    stated(host_with(&[("a", "torznab", true, 30)]))
}

#[kroma::test]
async fn the_routes_answer_the_search_contract() {
    conformance::<search::Point>(app()).await.assert();
}

#[kroma::test]
async fn the_routes_answer_the_db_contract() {
    conformance::<db::Point>(app()).await.assert();
}

#[kroma::test]
async fn the_routes_answer_the_torrent_fetch_contract() {
    conformance::<torrent_fetch::Point>(app()).await.assert();
}

#[kroma::test]
async fn the_builtin_engine_answers_the_engine_contract() {
    conformance::<engine::Point>(app()).await.assert();
}
