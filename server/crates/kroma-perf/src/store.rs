use std::path::Path;
use std::sync::Mutex;

use anyhow::Context;
use rusqlite::{params, Connection};
use serde::de::DeserializeOwned;

use crate::hook::ignore_database;
use crate::memory::MemoryReading;
use crate::recent::{Bucket, HOUR_MS};
use crate::scope::now_ms;
use crate::segment::Descriptor;
use crate::slow::SlowRequest;

mod retention;

use retention::tidy;

const SCHEMA_VERSION: i64 = 1;

const SCHEMA: &str = "
    CREATE TABLE IF NOT EXISTS history (
        start_ms INTEGER NOT NULL,
        span_ms INTEGER NOT NULL,
        boot TEXT NOT NULL,
        build TEXT NOT NULL,
        bucket TEXT NOT NULL,
        PRIMARY KEY (start_ms, span_ms, boot, build)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS slow (
        id INTEGER PRIMARY KEY,
        at_ms INTEGER NOT NULL,
        name TEXT NOT NULL,
        total_us INTEGER NOT NULL,
        body TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS slow_at ON slow (at_ms);
    CREATE TABLE IF NOT EXISTS memory (
        at_ms INTEGER PRIMARY KEY,
        body TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS catalog (
        key INTEGER PRIMARY KEY,
        kind TEXT NOT NULL,
        label TEXT NOT NULL,
        origin TEXT
    );";

/// What the profiler has measured since its last save: the hours whose content
/// changed, and the slow requests, segment names and memory readings it has not
/// written yet.
#[derive(Default)]
pub(crate) struct Unsaved {
    pub hours: Vec<Bucket>,
    pub slow: Vec<SlowRequest>,
    pub names: Vec<(u64, Descriptor)>,
    pub memory: Vec<MemoryReading>,
}

impl Unsaved {
    fn is_empty(&self) -> bool {
        self.hours.is_empty()
            && self.slow.is_empty()
            && self.names.is_empty()
            && self.memory.is_empty()
    }
}

struct Tag {
    boot: String,
    build: String,
}

/// The measured history on disk: hours for two days, then days for a month,
/// and the slow requests and memory readings of the last week. Measurements
/// only: a file of another schema version is emptied rather than migrated.
pub struct Store {
    connection: Mutex<Connection>,
    tag: Tag,
}

impl Store {
    pub fn open(path: &Path, build: &str) -> anyhow::Result<Store> {
        ignore_database(path);
        let connection =
            Connection::open(path).with_context(|| format!("open {}", path.display()))?;
        connection.execute_batch("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL;")?;
        ensure_schema(&connection)?;
        Ok(Store {
            connection: Mutex::new(connection),
            tag: Tag {
                boot: format!("{}-{}", std::process::id(), now_ms()),
                build: build.to_string(),
            },
        })
    }

    pub(crate) fn save(&self, unsaved: &Unsaved) -> anyhow::Result<()> {
        if unsaved.is_empty() {
            return Ok(());
        }
        let mut connection = self.connection.lock().unwrap();
        let transaction = connection.transaction()?;
        write_unsaved(&transaction, unsaved, &self.tag)?;
        Ok(transaction.commit()?)
    }

    pub(crate) fn read_since(&self, since_ms: i64) -> anyhow::Result<Bucket> {
        let connection = self.connection.lock().unwrap();
        let mut statement =
            connection.prepare("SELECT bucket FROM history WHERE start_ms + span_ms > ?1")?;
        let rows = statement.query_map([since_ms], |row| row.get::<_, String>(0))?;
        let mut merged = Bucket::default();
        for text in rows {
            merged.merge(&serde_json::from_str(&text?)?);
        }
        Ok(merged)
    }

    pub(crate) fn slow_request(&self, id: u64) -> Option<SlowRequest> {
        let connection = self.connection.lock().unwrap();
        let body: String = connection
            .query_row(
                "SELECT body FROM slow WHERE id = ?1",
                [i64::try_from(id).ok()?],
                |row| row.get(0),
            )
            .ok()?;
        serde_json::from_str(&body).ok()
    }

    pub(crate) fn slow_since(&self, since_ms: i64) -> anyhow::Result<Vec<SlowRequest>> {
        self.bodies_since(
            "SELECT body FROM slow WHERE at_ms >= ?1 ORDER BY at_ms",
            since_ms,
        )
    }

    pub(crate) fn memory_since(&self, since_ms: i64) -> anyhow::Result<Vec<MemoryReading>> {
        self.bodies_since("SELECT body FROM memory WHERE at_ms >= ?1", since_ms)
    }

    fn bodies_since<T: DeserializeOwned>(
        &self,
        select: &str,
        since_ms: i64,
    ) -> anyhow::Result<Vec<T>> {
        let connection = self.connection.lock().unwrap();
        let mut statement = connection.prepare(select)?;
        let rows = statement.query_map([since_ms], |row| row.get::<_, String>(0))?;
        rows.map(|body| Ok(serde_json::from_str(&body?)?)).collect()
    }

    pub(crate) fn names(&self) -> anyhow::Result<Vec<(u64, Descriptor)>> {
        let connection = self.connection.lock().unwrap();
        let mut statement = connection.prepare("SELECT key, kind, label, origin FROM catalog")?;
        let rows = statement.query_map([], |row| {
            let descriptor = Descriptor {
                kind: row.get(1)?,
                label: row.get(2)?,
                origin: row.get(3)?,
            };
            Ok((row.get::<_, i64>(0)?.cast_unsigned(), descriptor))
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }
}

fn ensure_schema(connection: &Connection) -> anyhow::Result<()> {
    let version: i64 = connection.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version != SCHEMA_VERSION {
        connection.execute_batch(
            "DROP TABLE IF EXISTS history; DROP TABLE IF EXISTS slow;
             DROP TABLE IF EXISTS catalog; DROP TABLE IF EXISTS memory;",
        )?;
    }
    connection.execute_batch(SCHEMA)?;
    connection.pragma_update(None, "user_version", SCHEMA_VERSION)?;
    Ok(())
}

fn write_unsaved(connection: &Connection, unsaved: &Unsaved, tag: &Tag) -> anyhow::Result<()> {
    let (mut hours, mut slow) = (unsaved.hours.iter(), unsaved.slow.iter());
    hours.try_for_each(|hour| write_hour(connection, hour, tag))?;
    slow.try_for_each(|request| write_slow(connection, request))?;
    write_memory(connection, &unsaved.memory)?;
    write_names(connection, &unsaved.names)?;
    if !unsaved.hours.is_empty() {
        tidy(connection, now_ms())?;
    }
    Ok(())
}

fn write_hour(connection: &Connection, hour: &Bucket, tag: &Tag) -> anyhow::Result<()> {
    connection.execute(
        "INSERT OR REPLACE INTO history (start_ms, span_ms, boot, build, bucket) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![hour.start_ms, HOUR_MS, tag.boot, tag.build, serde_json::to_string(hour)?],
    )?;
    Ok(())
}

fn write_slow(connection: &Connection, request: &SlowRequest) -> anyhow::Result<()> {
    connection.execute(
        "INSERT OR REPLACE INTO slow (id, at_ms, name, total_us, body) VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            i64::try_from(request.id)?,
            request.at_ms,
            request.name,
            i64::try_from(request.total_us)?,
            serde_json::to_string(request)?
        ],
    )?;
    Ok(())
}

fn write_memory(connection: &Connection, readings: &[MemoryReading]) -> anyhow::Result<()> {
    let mut insert =
        connection.prepare_cached("INSERT OR REPLACE INTO memory (at_ms, body) VALUES (?1, ?2)")?;
    for reading in readings {
        insert.execute(params![reading.at_ms, serde_json::to_string(reading)?])?;
    }
    Ok(())
}

fn write_names(connection: &Connection, names: &[(u64, Descriptor)]) -> anyhow::Result<()> {
    let mut insert = connection.prepare_cached(
        "INSERT OR IGNORE INTO catalog (key, kind, label, origin) VALUES (?1, ?2, ?3, ?4)",
    )?;
    for (key, descriptor) in names {
        insert.execute(params![
            key.cast_signed(),
            descriptor.kind,
            descriptor.label,
            descriptor.origin
        ])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
