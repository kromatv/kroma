//! A run that may happen only once at a time, as a row every instance of this
//! module sees. It expires, because an instance that dies takes its `Drop` with
//! it, and a live run keeps it by renewing as it goes.

use std::collections::hash_map::RandomState;
use std::hash::{BuildHasher, Hasher};

use anyhow::Result;
use kroma::db::Pool;
use kroma::primitives::now_ms;
use rusqlite::params;

#[derive(Debug, Clone, Copy)]
pub(crate) struct Lease {
    name: &'static str,
    lasts_ms: i64,
}

pub(crate) const SEARCH: Lease = Lease {
    name: "on-demand-search",
    lasts_ms: 15 * 60 * 1000,
};

pub(crate) fn import_lock(store: &Pool) -> Result<rusqlite::Connection> {
    let conn = rusqlite::Connection::open(store.path().with_file_name("import-lock.sqlite"))?;
    conn.pragma_update(None, "busy_timeout", 0)?;
    Ok(conn)
}

pub(crate) fn claim_import(
    conn: &mut rusqlite::Connection,
) -> Result<Option<rusqlite::Transaction<'_>>> {
    use rusqlite::{Error, ErrorCode, TransactionBehavior};
    match conn.transaction_with_behavior(TransactionBehavior::Immediate) {
        Ok(lock) => Ok(Some(lock)),
        Err(Error::SqliteFailure(e, _))
            if matches!(e.code, ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) =>
        {
            Ok(None)
        }
        Err(e) => Err(e.into()),
    }
}

const HELD: &str = "SELECT EXISTS (SELECT 1 FROM run_leases WHERE name = ?1 AND expires_at > ?2)";

const CLAIM: &str = "INSERT INTO run_leases (name, holder, expires_at) VALUES (?1, ?2, ?3) \
    ON CONFLICT(name) DO UPDATE SET holder = excluded.holder, expires_at = excluded.expires_at \
    WHERE run_leases.expires_at <= ?4";

impl Lease {
    pub(crate) fn held(self, store: &Pool, now: i64) -> Result<bool> {
        store.query_row(HELD, params![self.name, now], |r| r.get(0))
    }

    pub(crate) fn claim(self, store: &Pool, now: i64) -> Result<Option<Slot>> {
        let holder = format!("{:016x}", RandomState::new().build_hasher().finish());
        let taken = store.execute(CLAIM, params![self.name, holder, now + self.lasts_ms, now])?;
        Ok((taken == 1).then(|| Slot {
            store: store.clone(),
            holder,
            lease: self,
        }))
    }
}

pub(crate) struct Slot {
    store: Pool,
    holder: String,
    lease: Lease,
}

const RENEW: &str = "UPDATE run_leases SET expires_at = ?1 WHERE name = ?2 AND holder = ?3";

impl Slot {
    pub(crate) fn renew(&self) {
        self.renew_at(now_ms());
    }

    fn renew_at(&self, now: i64) {
        let renewed = self.store.write(
            RENEW,
            params![now + self.lease.lasts_ms, self.lease.name, self.holder],
        );
        if let Err(e) = renewed {
            tracing::warn!(lease = self.lease.name, error = %format!("{e:#}"), "could not renew the lease");
        }
    }
}

const FREE: &str = "DELETE FROM run_leases WHERE name = ?1 AND holder = ?2";

impl Drop for Slot {
    fn drop(&mut self) {
        let freed = self
            .store
            .write(FREE, params![self.lease.name, self.holder]);
        if let Err(e) = freed {
            tracing::warn!(lease = self.lease.name, error = %format!("{e:#}"), "could not free the lease");
        }
    }
}

#[cfg(test)]
mod tests {
    use kroma::db::testing::{TempPool, temp_pool};

    use super::*;

    const NOW: i64 = 1_000_000;
    const LASTS_MS: i64 = SEARCH.lasts_ms;

    fn store() -> TempPool {
        let pool = temp_pool("acq-lease");
        crate::rules::schema::install(&pool);
        pool
    }

    #[test]
    fn one_run_holds_the_search_and_ending_frees_it() {
        let store = store();

        let held_by_first = SEARCH.claim(&store, NOW).unwrap().expect("a free search");

        assert!(SEARCH.claim(&store, NOW).unwrap().is_none());
        assert!(SEARCH.held(&store, NOW).unwrap());

        drop(held_by_first);
        assert!(!SEARCH.held(&store, NOW).unwrap());
        assert!(SEARCH.claim(&store, NOW).unwrap().is_some());
    }

    #[test]
    fn a_run_that_died_holding_the_search_loses_it_when_the_lease_runs_out() {
        let store = store();
        std::mem::forget(SEARCH.claim(&store, NOW).unwrap().expect("a free search"));

        assert!(SEARCH.claim(&store, NOW + LASTS_MS - 1).unwrap().is_none());
        assert!(SEARCH.held(&store, NOW + LASTS_MS - 1).unwrap());

        assert!(!SEARCH.held(&store, NOW + LASTS_MS).unwrap());
        assert!(SEARCH.claim(&store, NOW + LASTS_MS).unwrap().is_some());
    }

    #[test]
    fn a_run_that_renews_keeps_the_search_past_its_first_lease() {
        let store = store();
        let run = SEARCH.claim(&store, NOW).unwrap().expect("a free search");

        run.renew_at(NOW + LASTS_MS - 1);

        assert!(SEARCH.claim(&store, NOW + LASTS_MS).unwrap().is_none());
        assert!(SEARCH.held(&store, NOW + LASTS_MS).unwrap());
    }

    #[test]
    fn a_run_that_outlived_its_lease_does_not_free_the_run_that_took_over() {
        let store = store();
        let late = SEARCH.claim(&store, NOW).unwrap().expect("a free search");
        let current = SEARCH
            .claim(&store, NOW + LASTS_MS)
            .unwrap()
            .expect("expired");

        late.renew_at(NOW + LASTS_MS + 1);
        drop(late);

        assert!(SEARCH.held(&store, NOW + LASTS_MS + 1).unwrap());
        assert!(SEARCH.claim(&store, NOW + LASTS_MS + 1).unwrap().is_none());
        drop(current);
    }

    #[test]
    fn a_second_connection_cannot_import_until_the_first_releases_its_transaction() {
        let store = store();
        let mut first = import_lock(&store).unwrap();
        let mut second = import_lock(&store).unwrap();
        let lock = claim_import(&mut first).unwrap().unwrap();

        assert!(claim_import(&mut second).unwrap().is_none());
        drop(lock);
        assert!(claim_import(&mut second).unwrap().is_some());
    }

    #[test]
    fn a_connection_already_importing_cannot_claim_the_import_again() {
        let pool = store();
        let mut conn = import_lock(&pool).unwrap();
        conn.execute_batch("BEGIN").unwrap();

        assert!(claim_import(&mut conn).is_err());
    }

    #[test]
    fn a_run_whose_lease_table_is_gone_ends_without_a_panic() {
        let pool = store();
        let slot = SEARCH.claim(&pool, 0).unwrap().unwrap();
        pool.write("DROP TABLE run_leases", []).unwrap();

        slot.renew();
        drop(slot);

        assert!(SEARCH.held(&pool, 0).is_err());
    }

    #[test]
    fn a_second_import_gives_up_at_once_instead_of_waiting_on_the_first() {
        let store = store();
        let mut first = import_lock(&store).unwrap();
        let mut second = import_lock(&store).unwrap();
        let _held = claim_import(&mut first).unwrap().unwrap();

        let asked = std::time::Instant::now();
        let refused = claim_import(&mut second).unwrap();

        assert!(refused.is_none());
        assert!(asked.elapsed() < std::time::Duration::from_secs(1), "{:?}", asked.elapsed());
    }

    #[test]
    fn the_import_and_the_search_hold_their_leases_apart() {
        let store = store();

        let search = SEARCH.claim(&store, NOW).unwrap();
        let mut conn = import_lock(&store).unwrap();
        let import = claim_import(&mut conn).unwrap();

        assert!(search.is_some());
        assert!(import.is_some());
    }
}
