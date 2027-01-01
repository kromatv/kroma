/// A stretch of a film, in milliseconds.
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
pub struct Span {
    pub from_ms: u64,
    pub to_ms: u64,
}

impl Span {
    /// `ms`, from half `wide_ms` before it to half after.
    pub fn around(ms: u64, wide_ms: u64) -> Self {
        Self {
            from_ms: ms.saturating_sub(wide_ms / 2),
            to_ms: ms + wide_ms / 2,
        }
    }
}

/// `spans` in order, those less than `gap_ms` apart made one.
pub fn joined(mut spans: Vec<Span>, gap_ms: u64) -> Vec<Span> {
    spans.sort_unstable();
    let mut out: Vec<Span> = Vec::new();
    for span in spans {
        match out.last_mut() {
            Some(last) if span.from_ms < last.to_ms + gap_ms => {
                last.to_ms = last.to_ms.max(span.to_ms);
            }
            _ => out.push(span),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn span(from_ms: u64, to_ms: u64) -> Span {
        Span { from_ms, to_ms }
    }

    #[test]
    fn a_moment_reaches_half_its_width_on_each_side_and_never_before_the_film() {
        assert_eq!(Span::around(10_000, 5_000), span(7_500, 12_500));
        assert_eq!(Span::around(1_000, 5_000), span(0, 3_500));
    }

    #[test]
    fn stretches_less_than_the_gap_apart_become_one() {
        let apart = vec![span(20_000, 25_000), span(0, 5_000), span(9_999, 12_000)];

        let out = joined(apart, 5_000);

        assert_eq!(out, vec![span(0, 12_000), span(20_000, 25_000)]);
    }

    #[test]
    fn a_stretch_a_whole_gap_away_stays_apart() {
        let out = joined(vec![span(0, 5_000), span(10_000, 12_000)], 5_000);

        assert_eq!(out.len(), 2);
    }

    #[test]
    fn a_stretch_inside_another_does_not_shorten_it() {
        let out = joined(vec![span(0, 60_000), span(10_000, 12_000)], 1);

        assert_eq!(out, vec![span(0, 60_000)]);
    }
}
