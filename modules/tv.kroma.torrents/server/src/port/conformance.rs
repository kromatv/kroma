use kroma::testing::{StubHost, conformance};
use kroma::host::HostStorage as _;

use super::{ledger, vpn};

use crate::points::torrents::{self, client, db, grab};

fn migrated() -> StubHost {
    let host = StubHost::with_core(kroma::db::testing::temp_pool("torrents-points"));
    crate::db::test_support::own_schema(&host.store().get().unwrap());
    host
}

#[tokio::test]
async fn the_embedded_engine_answers_the_client_contract() {
    let app = client::provide(super::client::Embedded).with_state(kroma::testing::ctx(StubHost::new()).into());

    conformance::<client::Point>(app).await.assert();
}

#[tokio::test]
async fn the_ledger_answers_the_grab_contract() {
    let app = ledger::routes().with_state(kroma::testing::ctx(migrated()).into());

    conformance::<grab::Point>(app).await.assert();
}

#[tokio::test]
async fn the_ledger_answers_the_db_contract() {
    let host = migrated();
    let row = crate::db::test_support::download("d1", "completed", 1);
    crate::db::insert_download(host.db(), &row).unwrap();
    let app = ledger::routes().with_state(kroma::testing::ctx(host).into());

    conformance::<db::Point>(app).await.assert();
}

#[tokio::test]
async fn the_vpn_routes_answer_the_vpn_contract() {
    let app = vpn::routes().with_state(kroma::testing::ctx(StubHost::new()).into());

    conformance::<torrents::vpn::Point>(app).await.assert();
}
