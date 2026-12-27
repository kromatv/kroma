use super::*;
use crate::search::remembered::recall;
use crate::search::test_support::{episode_target, indexer, release, TestRules};

mod sweeps;

fn cached(name: &str, seeders: u32, rules: &TestRules) -> CachedRelease {
    let (view, judged) = rules
        .judge()
        .release(&release(name, Some(seeders)), &indexer(0), &episode_target());
    CachedRelease {
        view,
        judged,
        magnet_or_url: "magnet:?xt=2".into(),
        info_hash: None,
        tmdb_id: 42,
    }
}

#[test]
fn two_scopes_of_one_subject_do_not_share_a_cache_slot() {
    let subject = Subject::request("r1");

    let a = subject.cache_key(SearchScope::Season { season: 1 });
    let b = subject.cache_key(SearchScope::Episode {
        season: 1,
        episode: 1,
    });

    assert_ne!(a, b);
    assert_ne!(a, Subject::request("r2").cache_key(SearchScope::Season { season: 1 }));
}

fn store() -> kroma::db::testing::TempPool {
    let pool = kroma::db::testing::temp_pool("acq-remembered");
    crate::rules::schema::install(&pool);
    pool
}

fn recalled(
    store: &kroma::db::testing::TempPool,
    subject: &Subject,
    scope: SearchScope,
    guid: &str,
    indexer_id: &str,
) -> Option<crate::search::remembered::RememberedRelease> {
    recall(store, &subject.cache_key(scope), guid, indexer_id).unwrap()
}

#[test]
fn the_database_hands_a_grab_back_the_release_the_search_showed() {
    let rules = TestRules::new();
    let store = store();
    let subject = Subject::request("req-cache");
    let scope = SearchScope::Episode {
        season: 4,
        episode: 2,
    };
    let shown = [cached("Show.S04E02.1080p", 9, &rules)];
    remember(&store, &subject.cache_key(scope), &shown, 1).unwrap();

    let found = recalled(&store, &subject, scope, "g1", "idx1").expect("remembered");

    assert_eq!(found.magnet_or_url, "magnet:?xt=2");
    assert_eq!(found.tmdb_id, 42);
    assert!(recalled(&store, &subject, SearchScope::All, "g1", "idx1").is_none());
    assert!(recalled(&store, &subject, scope, "other", "idx1").is_none());
    assert!(recalled(&store, &subject, scope, "g1", "other").is_none());
}

#[test]
fn a_release_read_back_says_everything_the_search_decided_about_it() {
    let rules = TestRules::new();
    let store = store();
    let subject = Subject::request("req-verdict");
    let mut shown = cached("Show.S01E01.1080p.WEB-DL.x265", 50, &rules);
    settle_verdict(&mut shown, &[], &rules.profile);
    let view = shown.view.clone();
    remember(&store, &subject.cache_key(SearchScope::All), &[shown], 1).unwrap();

    let found = recalled(&store, &subject, SearchScope::All, &view.guid, &view.indexer_id)
        .expect("remembered");

    assert_eq!(found.view.verdict, Some(kroma_scene::Verdict::Fill));
    assert_eq!(found.view.score, view.score);
    assert_eq!(found.view.quality, view.quality);
    assert_eq!(found.view.breakdown.len(), view.breakdown.len());
    assert_eq!(found.view.target, view.target);
}

#[test]
fn searching_again_replaces_what_the_last_search_showed() {
    let rules = TestRules::new();
    let store = store();
    let subject = Subject::request("req-again");
    let key = subject.cache_key(SearchScope::All);
    remember(&store, &key, &[cached("Show.S01E01.1080p", 9, &rules)], 1).unwrap();

    remember(&store, &key, &[], 2).unwrap();

    assert!(recalled(&store, &subject, SearchScope::All, "g1", "idx1").is_none());
}

#[test]
fn the_searches_kept_stop_growing_at_the_cap() {
    let rules = TestRules::new();
    let store = store();
    let shown = [cached("Show.S01E01.1080p", 9, &rules)];

    for n in 0..60 {
        remember(&store, &format!("key-{n}"), &shown, n).unwrap();
    }

    let conn = store.get().unwrap();
    let kept: i64 = conn
        .query_row("SELECT COUNT(*) FROM search_results", [], |r| r.get(0))
        .unwrap();
    assert!(kept <= 25, "{kept}");
}

#[test]
fn the_rules_rank_order_puts_the_best_first_and_the_refused_last() {
    let rules = TestRules::new();
    let mut list = [
        cached("Show.S01E01.1080p.WEB-DL.x264", 50, &rules),
        cached("Show.S01E01.2160p.WEB-DL.x265", 50, &rules),
        cached("Show.S01E01.1080p.WEB-DL.x265", 50, &rules),
    ];

    list.sort_by(best_first);

    let order: Vec<&str> = list.iter().map(|c| c.view.title.as_str()).collect();
    assert_eq!(
        order,
        [
            "Show.S01E01.1080p.WEB-DL.x265",
            "Show.S01E01.1080p.WEB-DL.x264",
            "Show.S01E01.2160p.WEB-DL.x265"
        ]
    );
    assert!(best_first(&list[2], &list[2]).is_eq());
}

#[test]
fn a_release_with_nothing_on_disk_fills_the_slot() {
    let rules = TestRules::new();
    let mut c = cached("Show.S01E01.1080p.WEB-DL.x265", 50, &rules);

    settle_verdict(&mut c, &[], &rules.profile);

    assert_eq!(c.view.verdict, Some(kroma_scene::Verdict::Fill));
    assert!(!c.view.upgrade);
}

#[test]
fn a_refused_release_loses_its_rank_and_says_why() {
    let rules = TestRules::new();
    let mut c = cached("Show.S01E01.1080p.WEB-DL.x265", 50, &rules);

    refuse(&mut c, "an earlier grab failed");
    settle_verdict(&mut c, &[], &rules.profile);

    assert!(c.judged.is_none());
    assert_eq!(c.view.verdict, None);
    assert_eq!(c.view.score, None);
    assert_eq!(
        c.view.rejected.as_deref(),
        Some("blocklist: an earlier grab failed")
    );
    assert_eq!(c.view.refusal.unwrap().rule, "blocklist");
}
