use std::collections::BTreeMap;

use rusqlite::{params, Connection};

use crate::recent::{floor, Bucket, HOUR_MS};

pub(super) const DAY_MS: i64 = 24 * HOUR_MS;
const HOURS_KEPT_MS: i64 = 2 * DAY_MS;
const HISTORY_KEPT_MS: i64 = 31 * DAY_MS;
const MOMENTS_KEPT_MS: i64 = 7 * DAY_MS;
const SLOW_KEPT_ROWS: i64 = 5_000;
const ALL_BOOTS: &str = "*";

pub(super) fn tidy(connection: &Connection, now: i64) -> anyhow::Result<()> {
    fold_old_hours_into_days(connection, now)?;
    connection.execute(
        "DELETE FROM history WHERE start_ms < ?1",
        [now - HISTORY_KEPT_MS],
    )?;
    let kept_from = now - MOMENTS_KEPT_MS;
    connection.execute("DELETE FROM slow WHERE at_ms < ?1", [kept_from])?;
    connection.execute("DELETE FROM memory WHERE at_ms < ?1", [kept_from])?;
    connection.execute(
        "DELETE FROM slow WHERE id NOT IN (SELECT id FROM slow ORDER BY at_ms DESC LIMIT ?1)",
        [SLOW_KEPT_ROWS],
    )?;
    Ok(())
}

fn fold_old_hours_into_days(connection: &Connection, now: i64) -> anyhow::Result<()> {
    let before = floor(now - HOURS_KEPT_MS, DAY_MS);
    for ((day_ms, build), mut day) in old_hours_by_day(connection, before)? {
        day.start_ms = day_ms;
        if let Some(text) = day_bucket(connection, day_ms, &build)? {
            day.merge(&serde_json::from_str(&text)?);
        }
        connection.execute(
            "INSERT OR REPLACE INTO history (start_ms, span_ms, boot, build, bucket) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![day_ms, DAY_MS, ALL_BOOTS, build, serde_json::to_string(&day)?],
        )?;
    }
    connection.execute(
        "DELETE FROM history WHERE span_ms = ?1 AND start_ms < ?2",
        params![HOUR_MS, before],
    )?;
    Ok(())
}

fn old_hours_by_day(
    connection: &Connection,
    before: i64,
) -> anyhow::Result<BTreeMap<(i64, String), Bucket>> {
    let mut old = connection.prepare(
        "SELECT start_ms, build, bucket FROM history WHERE span_ms = ?1 AND start_ms < ?2",
    )?;
    let rows = old.query_map(params![HOUR_MS, before], |row| {
        Ok((
            row.get::<_, i64>(0)?,
            row.get::<_, String>(1)?,
            row.get::<_, String>(2)?,
        ))
    })?;
    let mut days: BTreeMap<(i64, String), Bucket> = BTreeMap::new();
    for row in rows {
        let (start_ms, build, text) = row?;
        let day = days.entry((floor(start_ms, DAY_MS), build)).or_default();
        day.merge(&serde_json::from_str(&text)?);
    }
    Ok(days)
}

fn day_bucket(connection: &Connection, day_ms: i64, build: &str) -> anyhow::Result<Option<String>> {
    let mut statement = connection.prepare(
        "SELECT bucket FROM history WHERE start_ms = ?1 AND span_ms = ?2 AND boot = ?3 AND build = ?4",
    )?;
    let mut rows = statement.query(params![day_ms, DAY_MS, ALL_BOOTS, build])?;
    Ok(rows.next()?.map(|row| row.get(0)).transpose()?)
}
