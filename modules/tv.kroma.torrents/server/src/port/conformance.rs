use kroma::testing::{StubHost, conformance};
use kroma_module_sdk::host::HostStorage as _;

use super::{ledger, vpn};
use crate::engine::remote;

mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

use torrents::{client, db, grab};

fn migrated() -> StubHost {
    let host = StubHost::with_core(kroma_module_sdk::db::testing::temp_pool("torrents-points"));
    crate::db::test_support::own_schema(&host.store().get().unwrap());
    host
}

#[tokio::test]
async fn the_embedded_engine_answers_the_client_contract() {
    let app = remote::routes::<StubHost>().with_state(StubHost::new());

    conformance::<client::Point>(app).await.assert();
}

#[tokio::test]
async fn the_ledger_answers_the_grab_contract() {
    let app = ledger::routes::<StubHost>().with_state(migrated());

    conformance::<grab::Point>(app).await.assert();
}

#[tokio::test]
async fn the_ledger_answers_the_db_contract() {
    let host = migrated();
    let row = crate::db::test_support::download("d1", "completed", 1);
    crate::db::insert_download(host.db(), &row).unwrap();
    let app = ledger::routes::<StubHost>().with_state(host);

    conformance::<db::Point>(app).await.assert();
}

#[tokio::test]
async fn the_vpn_routes_answer_the_vpn_contract() {
    let app = vpn::routes::<StubHost>().with_state(StubHost::new());

    conformance::<torrents::vpn::Point>(app).await.assert();
}
