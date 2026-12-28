use super::*;
use crate::test_support::{pass, relay};

#[tokio::test(start_paused = true)]
async fn an_open_relay_forgets_who_is_long_gone() {
    let relay = relay();
    let gone = Arc::downgrade(&relay.licences.of(&pass(0)));

    let tidying = timeout(TIDY_EVERY * 2, relay.stay_tidy()).await;

    assert!(tidying.is_err());
    assert!(gone.upgrade().is_none());
}
