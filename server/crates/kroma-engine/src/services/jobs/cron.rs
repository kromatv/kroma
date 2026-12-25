//! A small, dependency-free cron parser and next-occurrence calculator: Vixie
//! 5-field syntax with an optional leading seconds field, plus the `@yearly` …
//! `@hourly` macros. When day-of-month and day-of-week are both restricted, a
//! day matches if either matches.

use std::num::NonZeroU8;

use anyhow::{anyhow, bail, Result};
use time::{Duration, OffsetDateTime};

#[derive(Debug, Clone)]
pub struct Cron {
    seconds: u64,
    minutes: u64,
    hours: u64,
    dom: u64,
    months: u64,
    dow: u64,
    dom_star: bool,
    dow_star: bool,
}

// A hard stop for an unsatisfiable spec like `0 0 30 2 *` (Feb 30th).
const MAX_STEPS: usize = 100_000;

impl Cron {
    pub fn parse(expr: &str) -> Result<Cron> {
        let trimmed = expr.trim();
        let expanded = expand_macro(trimmed);
        let fields: Vec<&str> = expanded.split_whitespace().collect();

        let (sec_spec, rest) = match fields.len() {
            6 => (fields[0], &fields[1..]),
            5 => ("0", &fields[..]),
            n => bail!("cron must have 5 or 6 fields, got {n}: {trimmed:?}"),
        };

        let seconds = SECONDS.parse(sec_spec)?.0;
        let (minutes, _) = MINUTES.parse(rest[0])?;
        let (hours, _) = HOURS.parse(rest[1])?;
        let (dom, dom_star) = DAYS.parse(rest[2])?;
        let (months, _) = MONTHS.parse(rest[3])?;
        let (mut dow, dow_star) = WEEKDAYS.parse(rest[4])?;
        // Cron allows 7 for Sunday: fold it onto bit 0.
        dow |= dow >> 7;

        Ok(Cron {
            seconds,
            minutes,
            hours,
            dom,
            months,
            dow,
            dom_star,
            dow_star,
        })
    }

    pub fn is_valid(expr: &str) -> bool {
        Cron::parse(expr).is_ok()
    }

    /// The first instant strictly after `after` that matches, preserving its UTC
    /// offset, so callers can evaluate in any timezone by shifting `after` to it.
    pub fn next_after(&self, after: OffsetDateTime) -> Option<OffsetDateTime> {
        let mut t = after.replace_nanosecond(0).ok()? + Duration::SECOND;
        for _ in 0..MAX_STEPS {
            let Some(skip) = self.skip(t) else {
                return Some(t);
            };
            t = skip(t)?;
        }
        None
    }

    fn skip(&self, t: OffsetDateTime) -> Option<Skip> {
        let fields: [(bool, Skip); 5] = [
            (bit(self.months, u8::from(t.month())), next_month),
            (self.day_matches(t), next_midnight),
            (bit(self.hours, t.hour()), next_hour),
            (bit(self.minutes, t.minute()), next_minute),
            (bit(self.seconds, t.second()), |t| {
                Some(t + Duration::SECOND)
            }),
        ];
        let first = fields.into_iter().find(|(matches, _)| !matches);
        first.map(|(_, skip)| skip)
    }

    fn day_matches(&self, t: OffsetDateTime) -> bool {
        let dom_ok = bit(self.dom, t.day());
        let dow_ok = bit(self.dow, t.weekday().number_days_from_sunday());
        match (self.dom_star, self.dow_star) {
            (true, true) => true,
            (false, true) => dom_ok,
            (true, false) => dow_ok,
            (false, false) => dom_ok || dow_ok,
        }
    }
}

type Skip = fn(OffsetDateTime) -> Option<OffsetDateTime>;

#[inline]
fn bit(mask: u64, v: u8) -> bool {
    mask & (1u64 << v) != 0
}

fn next_month(t: OffsetDateTime) -> Option<OffsetDateTime> {
    let within_next = t.date().replace_day(1).ok()? + Duration::days(31);
    let first = within_next.replace_day(1).ok()?;
    Some(first.midnight().assume_offset(t.offset()))
}

fn next_hour(t: OffsetDateTime) -> Option<OffsetDateTime> {
    Some(t.replace_minute(0).ok()?.replace_second(0).ok()? + Duration::HOUR)
}

fn next_minute(t: OffsetDateTime) -> Option<OffsetDateTime> {
    Some(t.replace_second(0).ok()? + Duration::MINUTE)
}

fn next_midnight(t: OffsetDateTime) -> Option<OffsetDateTime> {
    let next = t.date().next_day()?;
    Some(next.midnight().assume_offset(t.offset()))
}

/// The values a field of the spec may take, and the names of the first ones.
struct Field {
    min: u8,
    max: u8,
    names: &'static [&'static str],
}

const SECONDS: Field = numbers(0, 59);
const MINUTES: Field = numbers(0, 59);
const HOURS: Field = numbers(0, 23);
const DAYS: Field = numbers(1, 31);
const MONTHS: Field = Field {
    names: &[
        "jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec",
    ],
    ..numbers(1, 12)
};
const WEEKDAYS: Field = Field {
    names: &["sun", "mon", "tue", "wed", "thu", "fri", "sat"],
    ..numbers(0, 7)
};

const fn numbers(min: u8, max: u8) -> Field {
    Field {
        min,
        max,
        names: &[],
    }
}

impl Field {
    // The returned flag is whether the field was a bare `*`, which the dom/dow
    // either-or rule needs.
    fn parse(&self, spec: &str) -> Result<(u64, bool)> {
        let spec = spec.trim();
        if spec.is_empty() {
            bail!("empty cron field");
        }
        let mut mask = 0u64;
        for part in spec.split(',') {
            mask |= self.part(part.trim())?;
        }
        Ok((mask, spec == "*"))
    }

    fn part(&self, part: &str) -> Result<u64> {
        let (range, step) = match part.split_once('/') {
            Some((range, step)) => (range, step.parse::<NonZeroU8>()),
            None => (part, Ok(NonZeroU8::MIN)),
        };
        let step = step
            .map_err(|_| anyhow!("bad step in {part:?}"))?
            .get()
            .into();
        let (lo, hi) = self.bounds(range, step)?;
        if lo > hi {
            bail!("range start {lo} > end {hi} in {part:?}");
        }
        Ok((lo..=hi).step_by(step).fold(0, |mask, v| mask | 1u64 << v))
    }

    fn bounds(&self, range: &str, step: usize) -> Result<(u8, u8)> {
        if range == "*" {
            return Ok((self.min, self.max));
        }
        if let Some((a, b)) = range.split_once('-') {
            return Ok((self.value(a)?, self.value(b)?));
        }
        let v = self.value(range)?;
        // `a/n` (no `-`) means a..=max stepping by n; a bare `a` is just a.
        Ok((v, if step > 1 { self.max } else { v }))
    }

    fn value(&self, tok: &str) -> Result<u8> {
        let tok = tok.trim();
        let named = (self.min..)
            .zip(self.names)
            .find(|(_, name)| name.eq_ignore_ascii_case(tok));
        let v = match named {
            Some((v, _)) => v,
            None => tok.parse().map_err(|_| anyhow!("bad cron value {tok:?}"))?,
        };
        if !(self.min..=self.max).contains(&v) {
            bail!("value {v} out of range {}-{}", self.min, self.max);
        }
        Ok(v)
    }
}

fn expand_macro(expr: &str) -> String {
    match expr {
        "@yearly" | "@annually" => "0 0 1 1 *",
        "@monthly" => "0 0 1 * *",
        "@weekly" => "0 0 * * 0",
        "@daily" | "@midnight" => "0 0 * * *",
        "@hourly" => "0 * * * *",
        other => other,
    }
    .to_string()
}

#[cfg(test)]
mod tests;
