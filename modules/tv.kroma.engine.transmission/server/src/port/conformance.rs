use kroma::testing::{StubHost, conformance};

use super::routes;

mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

#[tokio::test]
async fn the_routes_answer_the_torrents_client_contract() {
    let app = routes::<StubHost>().with_state(StubHost::new());

    let report = conformance::<torrents::client::Point>(app).await;

    report.assert();
}
