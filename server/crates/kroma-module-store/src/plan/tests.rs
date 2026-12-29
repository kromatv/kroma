use super::rows::plan_row;
use super::*;
use crate::catalog::Artifact;
use crate::test_support::published;
use kroma_module_supervisor::Origin;

const APP: &str = "tv.x.app";
const LIB: &str = "tv.x.lib";

/// A planner of `modules` on a server that holds `installed`.
pub(super) fn holding<'a>(modules: &'a [CatalogModule], installed: &[(&str, &str)]) -> Planner<'a> {
    let present = installed
        .iter()
        .map(|(id, version)| (id.to_string(), version.to_string()))
        .collect();
    Planner::with_present(modules, present, Vec::new())
}

pub(super) fn after_planning<'a>(mut planner: Planner<'a>, roots: &[&str]) -> Planner<'a> {
    planner.roots(roots).unwrap();
    planner
}

fn needing(id: &str, dependency: &str, range: Option<&str>) -> CatalogModule {
    CatalogModule {
        dependencies: vec![(dependency.into(), range.map(str::to_string))],
        ..published(id, "1.0.0")
    }
}

fn app_and_lib() -> [CatalogModule; 2] {
    [needing(APP, LIB, None), published(LIB, "1.0.0")]
}

fn order<'a>(planner: &Planner<'a>) -> Vec<&'a str> {
    planner.plan.iter().map(|p| p.entry.id.as_str()).collect()
}

fn refusal(modules: &[CatalogModule], root: &str) -> String {
    let refused = holding(modules, &[]).roots(&[root]);
    refused.unwrap_err().to_string()
}

#[test]
fn dependencies_land_before_their_dependents_and_only_roots_are_requested() {
    let modules = app_and_lib();

    let planned = after_planning(holding(&modules, &[]), &[APP]);

    let requested: Vec<bool> = planned.plan.iter().map(|p| p.requested).collect();
    assert_eq!(order(&planned), [LIB, APP]);
    assert_eq!(requested, [false, true]);
}

#[test]
fn a_shared_dependency_is_planned_once_for_two_dependents() {
    let modules = [
        needing("tv.x.a", LIB, None),
        needing("tv.x.b", LIB, None),
        published(LIB, "1.0.0"),
    ];

    let planned = after_planning(holding(&modules, &[]), &["tv.x.a", "tv.x.b"]);

    assert_eq!(order(&planned), [LIB, "tv.x.a", "tv.x.b"]);
}

#[test]
fn a_dependency_cycle_is_refused_by_name_rather_than_recursed_into() {
    let modules = [needing(APP, LIB, None), needing(LIB, APP, None)];

    let refused = refusal(&modules, APP);

    assert_eq!(
        refused,
        "dependency cycle in the registry involving 'tv.x.app'"
    );
}

#[test]
fn a_missing_root_and_a_missing_dependency_say_different_things() {
    let modules = [needing(APP, LIB, None)];

    let refused = [LIB, APP].map(|root| refusal(&modules, root));

    assert_eq!(
        refused,
        [
            "'tv.x.lib' is not in the registry",
            "dependency 'tv.x.lib' is neither installed nor in the registry",
        ]
    );
}

#[test]
fn a_module_this_server_is_too_old_for_blocks_the_plan_up_front() {
    let mut root = published(APP, "1.0.0");
    root.engines.insert("server".into(), ">=999.0.0".into());

    let refused = refusal(&[root], APP);

    let server = &catalog::this_server().server;
    let expected = format!("requires server >=999.0.0 (this server is {server})");
    assert!(refused.contains(&expected), "{refused}");
}

#[test]
fn a_module_that_needs_a_newer_core_schema_blocks_the_plan_up_front() {
    let has = crate::core_schema().version;
    let needs = has + 1;
    let mut root = published(APP, "1.0.0");
    root.engines.insert("core".into(), needs.to_string());

    let refused = refusal(&[root], APP);

    assert_eq!(
        refused,
        format!("'tv.x.app' requires core schema {needs} (this server's is {has})")
    );
}

#[test]
fn a_module_published_only_as_native_builds_blocks_the_plan_up_front() {
    let native = Artifact {
        target: Some("x86_64-unknown-linux-musl".into()),
        url: "https://x/tv.x.app-x86_64-unknown-linux-musl.kmod".into(),
        size: Some(1),
        sha256: Some("00".into()),
        signature: None,
    };
    let root = CatalogModule {
        artifacts: vec![native],
        ..catalog::test_module(APP, "1.0.0")
    };

    let refused = refusal(&[root], APP);

    assert_eq!(
        refused,
        "'tv.x.app' is a native build, which this server no longer runs"
    );
}

#[test]
fn a_dependency_already_installed_in_range_is_not_reinstalled() {
    let modules = [needing(APP, LIB, Some("^1.0.0")), published(LIB, "1.2.0")];

    let planned = after_planning(holding(&modules, &[(LIB, "1.1.0")]), &[APP]);

    assert_eq!(order(&planned), [APP]);
}

#[test]
fn a_registry_copy_that_misses_the_declared_range_is_refused_before_installing_it() {
    let modules = [needing(APP, LIB, Some("^2.0.0")), published(LIB, "1.0.0")];

    let refused = refusal(&modules, APP);

    assert_eq!(
        refused,
        "'tv.x.app' needs tv.x.lib@^2.0.0 but the registry has 1.0.0"
    );
}

#[test]
fn the_extra_roots_join_the_plan_without_repeating_the_one_asked_for() {
    let include = [APP, "tv.x.extra"].map(str::to_string);

    assert_eq!(root_list(APP, &include), [APP, "tv.x.extra"]);
}

fn installed_from(origin: Value) -> Origin {
    serde_json::from_value(origin).unwrap()
}

#[test]
fn a_plan_row_states_what_is_installed_and_what_was_asked_for() {
    let modules = app_and_lib();
    let planned = after_planning(holding(&modules, &[(APP, "0.9.0")]), &[APP]);
    let uploaded = installed_from(json!({ "kind": "upload", "installedAt": 0 }));

    let [lib, app] = [0, 1].map(|at| plan_row(&planned.plan[at], &uploaded));

    assert_eq!(lib["id"], LIB);
    assert!(lib["installedVersion"].is_null());
    assert_eq!(lib["requested"], false);
    assert_eq!(lib["installedElsewhere"], false);
    assert_eq!(app["installedVersion"], "0.9.0");
    assert_eq!(app["requested"], true);
    assert_eq!(app["size"], 10);
    assert_eq!(app["installedElsewhere"], true);
}

#[test]
fn an_operation_is_told_its_modules_without_what_is_installed() {
    let modules = app_and_lib();
    let planned = after_planning(holding(&modules, &[(APP, "0.9.0")]), &[APP]);

    let brief = plan_brief(&planned.plan);

    assert_eq!(
        brief,
        json!([entry_brief(&modules[1]), entry_brief(&modules[0])])
    );
    assert!(brief[1].get("installedVersion").is_none());
}

#[test]
fn a_plan_row_says_when_the_installed_copy_came_from_another_catalog() {
    let catalog = "https://theirs.example/modules.json";
    let modules = [CatalogModule {
        registry: catalog.into(),
        ..published(APP, "1.0.0")
    }];
    let planned = after_planning(holding(&modules, &[(APP, "0.9.0")]), &[APP]);

    let elsewhere = [
        json!({ "kind": "registry", "installedAt": 0, "registry": catalog }),
        json!({ "kind": "upload", "installedAt": 0 }),
    ]
    .map(|origin| {
        plan_row(&planned.plan[0], &installed_from(origin))["installedElsewhere"].as_bool()
    });

    assert_eq!(elsewhere, [Some(false), Some(true)]);
}

#[test]
fn an_update_names_the_module_it_brings_that_is_not_installed() {
    let modules = app_and_lib();
    let brought = |installed: &[(&str, &str)]| {
        let planned = after_planning(holding(&modules, installed), &[APP]);
        first_new(&planned.plan)
    };

    assert_eq!(brought(&[(APP, "0.9.0")]), Some(LIB));
    assert_eq!(brought(&[(APP, "0.9.0"), (LIB, "1.0.0")]), None);
}

#[test]
fn a_module_with_no_artifact_reports_no_size() {
    let bare = catalog::test_module(APP, "1.0.0");

    assert!(entry_brief(&bare)["size"].is_null());
}
