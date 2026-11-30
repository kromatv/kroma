use kroma::testing::conformance;

use super::{DbHost, host_with, routes};

mod indexer {
    kroma::contract!("tv.kroma.indexer");
}

use indexer::{db, engine, search, torrent_fetch};

fn app() -> axum::Router {
    routes::<DbHost>().with_state(host_with(&[("a", "torznab", true, 30)]))
}

#[tokio::test]
async fn the_routes_answer_the_search_contract() {
    conformance::<search::Point>(app()).await.assert();
}

#[tokio::test]
async fn the_routes_answer_the_db_contract() {
    conformance::<db::Point>(app()).await.assert();
}

#[tokio::test]
async fn the_routes_answer_the_torrent_fetch_contract() {
    conformance::<torrent_fetch::Point>(app()).await.assert();
}

#[tokio::test]
async fn the_builtin_engine_answers_the_engine_contract() {
    conformance::<engine::Point>(app()).await.assert();
}
