use crate::model::{ElementCounts, ElementRow, PipelineElements};

const LARGEST_PAGE: i64 = 100;

pub struct Filter {
    // `"all" | "attention" | "ok" | "pending" | "running" | "failed"`.
    pub status: String,
    // `"all" | "film" | "series" | "episode"`.
    pub kind: String,
    pub query: String,
    pub page: i64,
    pub limit: i64,
}

pub(super) fn page_of(all: &[ElementRow], filter: &Filter) -> PipelineElements {
    let query = filter.query.trim().to_lowercase();
    let matching: Vec<&ElementRow> = all
        .iter()
        .filter(|row| matches_filter(row, filter, &query))
        .collect();
    let total = matching.len() as i64;
    let limit = filter.limit.clamp(1, LARGEST_PAGE);
    let pages = ((total + limit - 1) / limit).max(1);
    let page = filter.page.clamp(0, pages - 1);
    let elements = matching
        .into_iter()
        .skip((page * limit) as usize)
        .take(limit as usize)
        .cloned()
        .collect();
    PipelineElements {
        total,
        page,
        pages,
        counts: tally_counts(all),
        elements,
    }
}

fn tally_counts(all: &[ElementRow]) -> ElementCounts {
    let count =
        |wanted: &dyn Fn(&ElementRow) -> bool| all.iter().filter(|row| wanted(row)).count() as i64;
    let overall = |status: &str| count(&|row| row.overall == status);
    let kind = |kind: &str| count(&|row| row.kind == kind);
    ElementCounts {
        total: all.len() as i64,
        ok: overall("ok"),
        pending: overall("pending"),
        running: overall("running"),
        failed: overall("failed"),
        film: kind("film"),
        series: kind("series"),
        episode: kind("episode"),
    }
}

fn matches_filter(row: &ElementRow, filter: &Filter, query: &str) -> bool {
    let titled = query.is_empty() || row.title.to_lowercase().contains(query);
    let of_kind = filter.kind == "all" || row.kind == filter.kind;
    titled && of_kind && has_status(row, &filter.status)
}

fn has_status(row: &ElementRow, status: &str) -> bool {
    match status {
        "all" => true,
        "attention" => row.overall != "ok",
        status => row.overall == status,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn row(kind: &str, overall: &str) -> ElementRow {
        ElementRow {
            id: "id1".into(),
            kind: kind.into(),
            title: "The Matrix".into(),
            poster: None,
            year: None,
            genre: None,
            duration_ms: None,
            season_count: None,
            treatments: Vec::new(),
            overall: overall.into(),
            ep_stats: None,
        }
    }

    #[test]
    fn tally_counts_rolls_up_status_and_kind() {
        let all = vec![
            row("film", "ok"),
            row("film", "failed"),
            row("series", "pending"),
            row("episode", "running"),
        ];
        let c = tally_counts(&all);
        assert_eq!(c.total, 4);
        assert_eq!((c.ok, c.failed, c.pending, c.running), (1, 1, 1, 1));
        assert_eq!((c.film, c.series, c.episode), (2, 1, 1));
    }

    #[test]
    fn a_status_or_kind_the_rollup_does_not_know_is_counted_in_the_total_only() {
        let all = vec![row("film", "blocked"), row("collection", "ok")];
        let c = tally_counts(&all);
        assert_eq!(c.total, 2);
        assert_eq!((c.ok, c.failed, c.pending, c.running), (1, 0, 0, 0));
        assert_eq!((c.film, c.series, c.episode), (1, 0, 0));
    }

    #[test]
    fn matches_filter_query_kind_and_status() {
        let f = |status: &str, kind: &str, query: &str| Filter {
            status: status.into(),
            kind: kind.into(),
            query: query.into(),
            page: 0,
            limit: 50,
        };
        let el = row("film", "failed");

        assert!(matches_filter(&el, &f("all", "all", ""), ""));
        assert!(matches_filter(&el, &f("all", "all", "matrix"), "matrix"));
        assert!(!matches_filter(
            &el,
            &f("all", "all", "inception"),
            "inception"
        ));

        assert!(!matches_filter(&el, &f("all", "series", ""), ""));
        assert!(matches_filter(&el, &f("all", "film", ""), ""));

        assert!(matches_filter(&el, &f("failed", "all", ""), ""));
        assert!(!matches_filter(&el, &f("ok", "all", ""), ""));
        assert!(matches_filter(&el, &f("attention", "all", ""), ""));
        assert!(!matches_filter(
            &row("film", "ok"),
            &f("attention", "all", ""),
            ""
        ));
    }
}
