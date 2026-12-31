use axum::http::{header, HeaderMap};

#[derive(Debug, PartialEq, Eq)]
pub(super) enum RangeOutcome {
    Full,
    Partial { start: u64, end: u64 },
    Unsatisfiable,
}

/// What the `Range` header asks of a file of `total` bytes. A header that is not
/// one plain byte range is left aside and the whole file served.
pub(super) fn parse_range(headers: &HeaderMap, total: u64) -> RangeOutcome {
    let Some(asked) = single_range(headers) else {
        return RangeOutcome::Full;
    };
    match bounds(asked, total) {
        Some((start, end)) => RangeOutcome::Partial { start, end },
        None => RangeOutcome::Unsatisfiable,
    }
}

/// The first byte the `Range` header asks for, whatever comes after it.
pub(super) fn first_byte(headers: &HeaderMap) -> Option<u64> {
    single_range(headers)?.0.parse().ok()
}

fn single_range(headers: &HeaderMap) -> Option<(&str, &str)> {
    let raw = headers.get(header::RANGE)?.to_str().ok()?;
    let spec = raw.strip_prefix("bytes=")?.trim();
    if spec.contains(',') {
        return None;
    }
    spec.split_once('-')
}

fn bounds((start, end): (&str, &str), total: u64) -> Option<(u64, u64)> {
    let last = total.checked_sub(1)?;
    if start.is_empty() {
        let wanted = end.parse().ok().filter(|bytes| *bytes > 0)?;
        return Some((total.saturating_sub(wanted), last));
    }
    let start = start.parse().ok()?;
    let end = match end {
        "" => last,
        end => last.min(end.parse().ok()?),
    };
    (start <= end).then_some((start, end))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asked(range: &str, total: u64) -> RangeOutcome {
        let headers = HeaderMap::from_iter([(header::RANGE, range.parse().unwrap())]);
        parse_range(&headers, total)
    }

    #[test]
    fn a_range_names_its_first_and_last_byte() {
        for (range, start, end) in [
            ("bytes=2-5", 2, 5),
            ("bytes=0-0", 0, 0),
            ("bytes= 9-9 ", 9, 9),
            ("bytes=7-", 7, 9),
            ("bytes=4-99", 4, 9),
            ("bytes=-3", 7, 9),
            ("bytes=-1", 9, 9),
            ("bytes=-99", 0, 9),
        ] {
            assert_eq!(
                asked(range, 10),
                RangeOutcome::Partial { start, end },
                "{range}"
            );
        }
    }

    #[test]
    fn a_header_that_is_not_one_byte_range_gets_the_whole_file() {
        assert_eq!(parse_range(&HeaderMap::new(), 10), RangeOutcome::Full);
        for range in ["items=0-5", "bytes=0-1,4-5", "bytes=5", "bytes="] {
            assert_eq!(asked(range, 10), RangeOutcome::Full, "{range}");
        }
    }

    #[test]
    fn a_range_with_no_byte_in_the_file_cannot_be_served() {
        for range in [
            "bytes=10-",
            "bytes=10-20",
            "bytes=5-2",
            "bytes=-0",
            "bytes=-",
            "bytes=a-5",
            "bytes=1-b",
        ] {
            assert_eq!(asked(range, 10), RangeOutcome::Unsatisfiable, "{range}");
        }
        assert_eq!(asked("bytes=0-", 0), RangeOutcome::Unsatisfiable);
    }
}
