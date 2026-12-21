use std::thread::{self, JoinHandle};

use kroma_module_host::HostStorage;

use kroma_domain::Notification;

use crate::db::Pool;

use super::credentials::{credentials, sender_for};
use super::deliver::{deliver_until, Delivery};
use super::{public_url_of, subject_of};

/// One push still to send: the reader it is for, and what their devices show.
pub type Push = (String, Notification);

pub(super) struct Outbox {
    pub(super) db: Pool,
    pub(super) public_url: Option<String>,
}

impl Outbox {
    pub(super) fn of<S: HostStorage>(state: &S) -> Self {
        Self {
            db: state.db().clone(),
            public_url: public_url_of(state),
        }
    }
}

/// Sends `pushes` in order on a thread of their own, so the request that raised
/// them answers without waiting on a push service. The server's push identity
/// is built there too: reaching Google for a token is a network call as well.
pub fn send_behind<S: HostStorage>(state: &S, pushes: Vec<Push>) -> Option<JoinHandle<()>> {
    let outbox = Outbox::of(state);
    let (credentials, subject) = (credentials(state), subject_of(state));
    let work = move || {
        kroma_perf::job("notify.push", || {
            let sender = sender_for(&credentials, subject);
            for (user_id, notification) in &pushes {
                deliver_until(&outbox, &sender, &Delivery::new(user_id, notification));
            }
        });
    };
    thread::Builder::new()
        .name("kroma-push".into())
        .spawn(work)
        .inspect_err(|e| tracing::warn!(target: "notify", "the pushes could not be sent: {e}"))
        .ok()
}
