use kroma_db::notifications::StoredNotification;
use kroma_domain::{DeliveryStatus, Notification, NotificationSpec, User};
use kroma_module_host::{Event, HostStorage};
use serde_json::json;

use super::{art, push, record, render, subject, types};
use crate::db::{self, PooledConn};
use crate::services::jobs::now_ms;

pub(super) struct Delivery<'a, S> {
    pub state: &'a S,
    pub spec: &'a NotificationSpec,
    pub types: &'a types::NotificationTypes,
}

#[derive(Default)]
pub(super) struct Delivered {
    pub sent: usize,
    pub pushes: Vec<push::Push>,
}

impl<S: HostStorage> Delivery<'_, S> {
    pub fn to_all(&self, recipients: &[User]) -> Delivered {
        let mut delivered = Delivered::default();
        for user in recipients {
            if let Err(e) = self.to(user, &mut delivered) {
                tracing::warn!(
                    error = %e, user = %user.id, event = self.spec.event.as_str(),
                    "notify: delivery failed"
                );
            }
        }
        delivered
    }

    // One connection for the whole DB half: the checks and the insert run on it
    // instead of taking two from the pool.
    fn to(&self, user: &User, delivered: &mut Delivered) -> anyhow::Result<()> {
        let conn = self.state.db().get()?;
        let Some(push_allowed) = self.wanted_by(&conn, user)? else {
            return Ok(());
        };
        let stored = self.store(&conn, user)?;
        match withheld(&conn, &stored, push_allowed)? {
            Some(why) => {
                drop(conn);
                record::withheld(self.state, &user.id, &stored.id, why);
            }
            None => {
                let push = (user.id.clone(), self.rendered(&conn, user, &stored));
                delivered.pushes.push(push);
            }
        }
        delivered.sent += 1;
        Ok(())
    }

    // Whether they may be pushed to, or `None` when they have this category or
    // type muted, or were told this already.
    fn wanted_by(&self, conn: &PooledConn, user: &User) -> anyhow::Result<Option<bool>> {
        let kind = self.types.kind_of(self.spec);
        let (in_app, push_allowed) =
            db::notifications::allows(conn, &user.id, self.spec.category(), kind)?;
        let wanted = in_app && !self.already_told(conn, user)?;
        Ok(wanted.then_some(push_allowed))
    }

    fn already_told(&self, conn: &PooledConn, user: &User) -> anyhow::Result<bool> {
        match self.spec.dedupe_key.as_deref() {
            Some(key) => Ok(db::notifications::holds_dedupe_key(conn, &user.id, key)?),
            None => Ok(false),
        }
    }

    // Writes the row and wakes this user's open clients. The event is addressed,
    // so the bell on someone else's browser does not tick for a notification that
    // isn't theirs. The row is returned rather than read back: rendering the push
    // needs exactly this.
    fn store(&self, conn: &PooledConn, user: &User) -> anyhow::Result<StoredNotification> {
        let id = crate::services::scan::short_hash(&format!(
            "notification|{}|{}|{}",
            user.id,
            self.spec.event.as_str(),
            crate::services::auth::random_token()
        ));
        let mut stored = StoredNotification::from_spec(id, self.spec, now_ms());
        let written = db::notifications::insert_notification(conn, user.id.as_str(), &stored)?;
        stored.id = written.id;
        stored.count = written.count;
        self.state.publish_to(
            &user.id,
            Event::new(
                "notification.created",
                json!({ "id": stored.id, "unread": written.unread, "unseen": written.unseen }),
            ),
        );
        Ok(stored)
    }

    // Sized on the way out: the device fetches the picture itself, over its own
    // network, and a lock-screen thumbnail has no use for the master (see `art`).
    fn rendered(
        &self,
        conn: &PooledConn,
        user: &User,
        stored: &StoredNotification,
    ) -> Notification {
        let subjects = subject::Subjects::from(
            db::notifications::subject_facts(conn, std::slice::from_ref(stored))
                .unwrap_or_default(),
        );
        art::sized_for_push(
            render::render(stored, render::locale_of(user), &subjects, self.types),
            &self
                .state
                .setting_str(crate::services::media_ticket::SIGNING_KEY_SETTING, ""),
        )
    }
}

// Best-effort: the row is already written, so a push service being down costs a
// push, not the notification.
fn withheld(
    conn: &PooledConn,
    stored: &StoredNotification,
    push_allowed: bool,
) -> anyhow::Result<Option<DeliveryStatus>> {
    if !push_allowed {
        return Ok(Some(DeliveryStatus::SkippedMuted));
    }
    let claimed = db::notifications::claim_push(conn, &stored.id, stored.created_at)?;
    Ok((!claimed).then_some(DeliveryStatus::Throttled))
}
