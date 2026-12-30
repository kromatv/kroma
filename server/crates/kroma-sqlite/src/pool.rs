//! The WAL connection pool.

use std::ops::{Deref, DerefMut};
use std::path::PathBuf;
use std::sync::atomic::AtomicU64;
use std::sync::Arc;
#[cfg(not(target_family = "wasm"))]
use std::sync::Weak;

use anyhow::{Context, Result};
use rusqlite::Connection;

#[cfg(not(target_family = "wasm"))]
use crate::PRAGMAS;

#[cfg(not(target_family = "wasm"))]
pub(crate) mod checkpoint;
mod idle;
mod statements;
#[cfg(not(target_family = "wasm"))]
mod turns;
mod watch;

pub(crate) use idle::Idle;
pub use watch::Generation;
pub(crate) use watch::Watches;

/// A small, cheap-to-clone WAL connection pool. Cloning shares the same idle
/// connection set (it's an `Arc` inside). Read queries on separate
/// `spawn_blocking` threads each check out their own connection, so WAL readers
/// run concurrently with the single writer.
pub type Pool = Arc<PoolInner>;

pub struct PoolInner {
    pub(crate) path: PathBuf,
    pub(crate) idle: Idle,
    pub(crate) watches: Arc<Watches>,
    // `None` for the core's own pool: the app is not scoped against itself. A
    // module's pool carries the grant its manifest declared (see [`Grant`]).
    #[cfg(not(target_family = "wasm"))]
    pub(crate) scope: Option<crate::authorizer::Scope>,
    #[cfg(not(target_family = "wasm"))]
    pub(crate) log: checkpoint::Log,
    #[cfg(not(target_family = "wasm"))]
    pub(crate) itself: Weak<PoolInner>,
}

pub(crate) struct Kept {
    conn: Connection,
    touched: Arc<AtomicU64>,
    _alive: Arc<()>,
}

impl PoolInner {
    /// The database file this pool opens.
    pub fn path(&self) -> &std::path::Path {
        &self.path
    }

    /// A [`Generation`] that moves when a statement on any of this pool's
    /// connections changes a row of one of `tables`, then again when that
    /// connection comes back to the pool, after its commit. Writes through
    /// another pool or process, and a `DELETE` with no `WHERE` (which SQLite
    /// runs without reporting rows), go unseen.
    #[cfg(not(target_family = "wasm"))]
    pub fn watch(&self, tables: &[&str]) -> Generation {
        self.watches.add(tables)
    }

    // In a component the host opens the file, applies the pragmas and the grant.
    #[cfg(target_family = "wasm")]
    fn open(&self) -> Result<Kept> {
        let conn = Connection::open(&self.path).context("open sqlite connection")?;
        Ok(Kept {
            conn,
            touched: Arc::default(),
            _alive: self.idle.counted(),
        })
    }

    #[cfg(not(target_family = "wasm"))]
    fn open(&self) -> Result<Kept> {
        let mut conn = crate::own_file::connect(&self.path, self.scope.as_ref())?;
        turns::until_free(|| conn.execute_batch(PRAGMAS)).context("apply pragmas")?;
        turns::take_turns(&mut conn, Weak::clone(&self.itself))?;
        // After the pragmas, never before: the authorizer denies PRAGMA, and
        // these are the host's own, not the module's.
        if let Some(scope) = &self.scope {
            scope.install(&mut conn).context("install storage grant")?;
        }
        let touched = Arc::<AtomicU64>::default();
        self.watches.hook(&mut conn, Arc::clone(&touched))?;
        Ok(Kept {
            conn,
            touched,
            _alive: self.idle.counted(),
        })
    }

    fn checkout(&self) -> Result<Kept> {
        self.idle.take_or(|| self.open())
    }

    fn give_back(&self, kept: Kept) {
        self.watches.returned(&kept.touched);
        self.idle.put(kept);
    }

    /// Check out a connection, returned to the pool on drop. A new one is opened
    /// while the pool has fewer than it keeps. Past that a caller waits for one
    /// to come back, and opens one more when none has for ten milliseconds, or
    /// after a tenth of a second.
    pub fn get(self: &Arc<Self>) -> Result<PooledConn> {
        Ok(PooledConn {
            inner: Some(self.checkout()?),
            pool: Arc::clone(self),
        })
    }
}

/// RAII connection handle; derefs to [`rusqlite::Connection`].
pub struct PooledConn {
    inner: Option<Kept>,
    pool: Pool,
}

impl Deref for PooledConn {
    type Target = Connection;
    fn deref(&self) -> &Connection {
        &self.inner.as_ref().expect("connection present").conn
    }
}

impl DerefMut for PooledConn {
    fn deref_mut(&mut self) -> &mut Connection {
        &mut self.inner.as_mut().expect("connection present").conn
    }
}

impl Drop for PooledConn {
    fn drop(&mut self) {
        let kept = self.inner.take().expect("connection present");
        self.pool.give_back(kept);
    }
}

#[cfg(test)]
mod pool_tests {
    #[test]
    fn a_returned_connection_is_reused_and_the_idle_set_stays_capped() {
        let pool = crate::testing::temp_pool("pool-cap");
        let max_idle = 4;

        {
            let first = pool.get().unwrap();
            first.execute_batch("SELECT 1").unwrap();
        }
        assert_eq!(
            pool.idle.kept(),
            1,
            "a dropped connection goes back"
        );

        let checked_out: Vec<_> = (0..max_idle + 3).map(|_| pool.get().unwrap()).collect();
        assert_eq!(pool.idle.kept(), 0);
        drop(checked_out);
        assert_eq!(
            pool.idle.kept(),
            max_idle,
            "connections past the cap are closed, not hoarded"
        );
    }

    fn pool_with_tables(tag: &str) -> crate::testing::TempPool {
        let pool = crate::testing::temp_pool(tag);
        pool.get()
            .unwrap()
            .execute_batch("CREATE TABLE seen (id INTEGER); CREATE TABLE other (id INTEGER);")
            .unwrap();
        pool
    }

    #[test]
    fn a_write_to_a_watched_table_moves_its_generation() {
        let pool = pool_with_tables("watch-write");
        let generation = pool.watch(&["seen"]);
        let before = generation.current();

        pool.get()
            .unwrap()
            .execute("INSERT INTO seen VALUES (1)", [])
            .unwrap();

        assert_ne!(generation.current(), before);
    }

    #[test]
    fn a_write_to_another_table_leaves_the_generation_where_it_was() {
        let pool = pool_with_tables("watch-other");
        let generation = pool.watch(&["seen"]);
        let before = generation.current();

        pool.get()
            .unwrap()
            .execute("INSERT INTO other VALUES (1)", [])
            .unwrap();

        assert_eq!(generation.current(), before);
    }

    #[test]
    fn the_generation_moves_again_when_the_writing_connection_goes_back() {
        let pool = pool_with_tables("watch-return");
        let generation = pool.watch(&["seen"]);
        let conn = pool.get().unwrap();
        conn.execute("INSERT INTO seen VALUES (1)", []).unwrap();
        let committed = generation.current();

        drop(conn);

        assert_ne!(generation.current(), committed);
    }

    #[test]
    fn a_writing_connection_going_back_leaves_a_watch_of_other_tables_where_it_was() {
        let pool = pool_with_tables("watch-return-other");
        let generation = pool.watch(&["seen"]);
        pool.watch(&["other"]);
        let before = generation.current();

        pool.get()
            .unwrap()
            .execute("INSERT INTO other VALUES (1)", [])
            .unwrap();

        assert_eq!(generation.current(), before);
    }

    #[test]
    fn a_watch_past_the_sixty_fourth_still_moves_when_its_table_is_written() {
        let pool = pool_with_tables("watch-many");
        for _ in 0..70 {
            pool.watch(&["other"]);
        }
        let generation = pool.watch(&["seen"]);
        let conn = pool.get().unwrap();
        conn.execute("INSERT INTO seen VALUES (1)", []).unwrap();
        let committed = generation.current();

        drop(conn);

        assert_ne!(generation.current(), committed);
    }
}
