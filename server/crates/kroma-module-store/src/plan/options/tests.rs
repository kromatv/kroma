use serde_json::Value;

use crate::catalog::CatalogModule;
use crate::plan::tests::{after_planning, holding};
use crate::plan::Planner;
use crate::test_support::{installed_module, published, test_app};

const SEARCH: &str = "tv.kroma.indexer/search";

fn point(instance: Option<&str>) -> Vec<(String, Option<String>)> {
    vec![(SEARCH.into(), instance.map(str::to_string))]
}

fn consuming(instance: Option<&str>) -> CatalogModule {
    CatalogModule {
        consumes: point(instance),
        ..published("tv.x.app", "1.0.0")
    }
}

fn answering(id: &str, instance: &str) -> CatalogModule {
    CatalogModule {
        contributes: point(Some(instance)),
        ..published(id, "1.0.0")
    }
}

fn suggesting(id: &str, extras: &[&str]) -> CatalogModule {
    CatalogModule {
        optional_dependencies: extras.iter().map(|id| (id.to_string(), None)).collect(),
        ..published(id, "1.0.0")
    }
}

fn offered_with(modules: &[CatalogModule]) -> (Vec<Value>, Vec<Value>) {
    after_planning(holding(modules, &[]), &["tv.x.app"]).optional()
}

#[test]
fn a_lone_contributor_is_suggested_for_an_unanswered_point() {
    let modules = [consuming(None), answering("tv.x.indexer", "builtin")];

    let (rows, missing) = offered_with(&modules);

    assert!(missing.is_empty());
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["id"], "tv.x.indexer");
    assert_eq!(rows[0]["point"], SEARCH);
    assert_eq!(rows[0]["for"], "tv.x.app");
    assert_eq!(rows[0]["suggested"], true);
}

#[test]
fn competing_contributors_are_offered_but_not_suggested() {
    let modules = [
        consuming(None),
        answering("tv.x.b", "b"),
        answering("tv.x.a", "a"),
    ];

    let (rows, missing) = offered_with(&modules);

    let offered: Vec<_> = rows
        .iter()
        .map(|row| (&row["id"], &row["suggested"]))
        .collect();
    assert!(missing.is_empty());
    assert_eq!(
        offered,
        [
            (&"tv.x.a".into(), &false.into()),
            (&"tv.x.b".into(), &false.into())
        ]
    );
}

#[test]
fn a_need_that_names_an_instance_is_answered_by_that_one_alone() {
    let elsewhere = CatalogModule {
        contributes: vec![("tv.kroma.other/point".into(), Some("builtin".into()))],
        ..published("tv.x.other", "1.0.0")
    };
    let modules = [
        consuming(Some("builtin")),
        elsewhere,
        answering("tv.x.indexer", "another"),
    ];

    let (rows, missing) = offered_with(&modules);

    assert!(rows.is_empty(), "{rows:?}");
    assert_eq!(missing.len(), 1);
    assert_eq!(missing[0]["point"], SEARCH);
    assert_eq!(missing[0]["id"], "builtin");
}

#[test]
fn a_point_the_plan_itself_answers_is_not_suggested() {
    let app = CatalogModule {
        dependencies: vec![("tv.x.engine".into(), None)],
        ..consuming(None)
    };

    let nothing = offered_with(&[app, answering("tv.x.engine", "builtin")]);

    assert_eq!(nothing, (Vec::new(), Vec::new()));
}

#[tokio::test]
async fn an_installed_contributor_answers_a_consumed_point() {
    let t = test_app();
    let answers = r#", "contributes": [{ "point": "tv.kroma.indexer/search", "id": "builtin" }]"#;
    installed_module(&t, "tv.x.other", answers);
    let modules = [consuming(None)];

    let nothing = after_planning(Planner::new(&t.state, &modules), &["tv.x.app"]).optional();

    assert_eq!(nothing, (Vec::new(), Vec::new()));
}

#[test]
fn an_optional_dependency_two_modules_name_is_offered_once() {
    let modules = [
        suggesting("tv.x.a", &["tv.x.vpn"]),
        suggesting("tv.x.b", &["tv.x.vpn"]),
        published("tv.x.vpn", "1.0.0"),
    ];

    let (rows, _) = after_planning(holding(&modules, &[]), &["tv.x.a", "tv.x.b"]).optional();

    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["for"], "tv.x.a");
}

#[test]
fn optional_dependencies_are_offered_unticked_unless_they_are_installed() {
    let modules = [
        suggesting("tv.x.app", &["tv.x.vpn", "tv.x.already"]),
        published("tv.x.vpn", "1.0.0"),
        published("tv.x.already", "1.0.0"),
    ];

    let holding = holding(&modules, &[("tv.x.already", "1.0.0")]);
    let (rows, _) = after_planning(holding, &["tv.x.app"]).optional();

    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0]["id"], "tv.x.vpn");
    assert!(rows[0]["point"].is_null());
    assert_eq!(rows[0]["suggested"], false);
}
