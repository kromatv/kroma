use super::rows::plan_row;
use super::*;
use crate::catalog::Artifact;
use kroma_module_supervisor::Origin;

fn module(id: &str, version: &str) -> CatalogModule {
    CatalogModule {
        artifacts: vec![Artifact {
            target: None,
            url: format!("https://x/{id}.kmod"),
            size: Some(10),
            sha256: Some("00".into()),
            signature: None,
        }],
        ..catalog::test_module(id, version)
    }
}

fn planner<'a>(modules: &'a [CatalogModule]) -> Planner<'a> {
    Planner::with_present(modules, HashMap::new(), Vec::new())
}

#[test]
fn dependencies_land_before_their_dependents_and_only_roots_are_requested() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), None)];
    let modules = vec![root, module("tv.x.lib", "1.0.0")];
    let mut p = planner(&modules);
    p.roots(&["tv.x.app"]).unwrap();
    let order: Vec<(&str, bool)> = p
        .plan
        .iter()
        .map(|x| (x.entry.id.as_str(), x.requested))
        .collect();
    assert_eq!(order, vec![("tv.x.lib", false), ("tv.x.app", true)]);
}

#[test]
fn a_lone_contributor_is_suggested_for_an_unanswered_point() {
    let mut root = module("tv.x.app", "1.0.0");
    root.consumes = vec![("tv.kroma.indexer/search".into(), None)];
    let mut provider = module("tv.x.indexer", "1.0.0");
    provider.contributes = vec![("tv.kroma.indexer/search".into(), Some("builtin".into()))];
    let modules = vec![root, provider];
    let mut p = planner(&modules);
    p.roots(&["tv.x.app"]).unwrap();
    let (rows, missing) = p.optional();
    assert!(missing.is_empty());
    assert_eq!(rows.len(), 1);
    assert_eq!(
        rows[0].get("id").and_then(Value::as_str),
        Some("tv.x.indexer")
    );
    assert_eq!(
        rows[0].get("point").and_then(Value::as_str),
        Some("tv.kroma.indexer/search")
    );
    assert_eq!(rows[0].get("for").and_then(Value::as_str), Some("tv.x.app"));
    assert_eq!(
        rows[0].get("suggested").and_then(Value::as_bool),
        Some(true)
    );
}

#[test]
fn competing_contributors_are_offered_but_not_suggested() {
    let mut root = module("tv.x.app", "1.0.0");
    root.consumes = vec![("tv.kroma.torrents/download-client".into(), None)];
    let mut a = module("tv.x.engine-a", "1.0.0");
    a.contributes = vec![("tv.kroma.torrents/download-client".into(), Some("a".into()))];
    let mut b = module("tv.x.engine-b", "1.0.0");
    b.contributes = vec![("tv.kroma.torrents/download-client".into(), Some("b".into()))];
    let modules = vec![root, a, b];
    let mut p = planner(&modules);
    p.roots(&["tv.x.app"]).unwrap();
    let (rows, missing) = p.optional();
    assert!(missing.is_empty());
    assert_eq!(rows.len(), 2);
    assert!(rows
        .iter()
        .all(|r| r.get("suggested").and_then(Value::as_bool) == Some(false)));
}

#[test]
fn a_point_the_plan_itself_answers_is_not_suggested() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.engine".into(), None)];
    root.consumes = vec![("tv.kroma.torrents/download-client".into(), None)];
    let mut dep = module("tv.x.engine", "1.0.0");
    dep.contributes = vec![(
        "tv.kroma.torrents/download-client".into(),
        Some("builtin".into()),
    )];
    let modules = vec![root, dep];
    let mut p = planner(&modules);
    p.roots(&["tv.x.app"]).unwrap();
    let (rows, missing) = p.optional();
    assert!(rows.is_empty(), "{rows:?}");
    assert!(missing.is_empty());
}

#[tokio::test]
async fn an_installed_contributor_answers_a_consumed_point() {
    let t = crate::test_support::test_app();
    let answers = r#", "contributes": [{ "point": "tv.kroma.indexer/search", "id": "builtin" }]"#;
    crate::test_support::installed_module(&t, "tv.x.other", answers);
    let mut root = module("tv.x.app", "1.0.0");
    root.consumes = vec![("tv.kroma.indexer/search".into(), None)];
    let modules = vec![root];
    let mut p = Planner::new(&t.state, &modules);

    p.roots(&["tv.x.app"]).unwrap();
    let (rows, missing) = p.optional();

    assert!(rows.is_empty());
    assert!(missing.is_empty());
}

#[test]
fn an_unanswerable_point_is_reported_missing() {
    let mut root = module("tv.x.app", "1.0.0");
    root.consumes = vec![("tv.kroma.whisper/transcribe".into(), Some("whisper".into()))];
    let modules = vec![root];
    let mut p = planner(&modules);
    p.roots(&["tv.x.app"]).unwrap();
    let (rows, missing) = p.optional();
    assert!(rows.is_empty());
    assert_eq!(missing.len(), 1);
    assert_eq!(
        missing[0].get("point").and_then(Value::as_str),
        Some("tv.kroma.whisper/transcribe")
    );
    assert_eq!(
        missing[0].get("id").and_then(Value::as_str),
        Some("whisper")
    );
}

#[test]
fn a_shared_dependency_is_planned_once_for_two_dependents() {
    let mut a = module("tv.x.a", "1.0.0");
    a.dependencies = vec![("tv.x.lib".into(), None)];
    let mut b = module("tv.x.b", "1.0.0");
    b.dependencies = vec![("tv.x.lib".into(), None)];
    let modules = vec![a, b, module("tv.x.lib", "1.0.0")];
    let mut p = planner(&modules);
    p.roots(&["tv.x.a", "tv.x.b"]).unwrap();
    let order: Vec<&str> = p.plan.iter().map(|x| x.entry.id.as_str()).collect();
    assert_eq!(order, vec!["tv.x.lib", "tv.x.a", "tv.x.b"]);
}

#[test]
fn a_dependency_cycle_is_refused_by_name_rather_than_recursed_into() {
    let mut a = module("tv.x.a", "1.0.0");
    a.dependencies = vec![("tv.x.b".into(), None)];
    let mut b = module("tv.x.b", "1.0.0");
    b.dependencies = vec![("tv.x.a".into(), None)];
    let modules = vec![a, b];
    let mut p = planner(&modules);
    let err = p.roots(&["tv.x.a"]).unwrap_err().to_string();
    assert!(err.contains("cycle"), "{err}");
}

#[test]
fn a_missing_root_and_a_missing_dependency_say_different_things() {
    let modules = vec![module("tv.x.app", "1.0.0")];
    let err = planner(&modules)
        .roots(&["tv.x.absent"])
        .unwrap_err()
        .to_string();
    assert_eq!(err, "'tv.x.absent' is not in the registry");

    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.absent".into(), None)];
    let modules = vec![root];
    let err = planner(&modules)
        .roots(&["tv.x.app"])
        .unwrap_err()
        .to_string();
    assert_eq!(
        err,
        "dependency 'tv.x.absent' is neither installed nor in the registry"
    );
}

#[test]
fn a_module_this_server_is_too_old_for_blocks_the_plan_up_front() {
    let mut root = module("tv.x.app", "1.0.0");
    root.engines.insert("server".into(), ">=999.0.0".into());
    let modules = vec![root];
    let err = planner(&modules)
        .roots(&["tv.x.app"])
        .unwrap_err()
        .to_string();
    assert!(err.contains("requires server >=999.0.0"), "{err}");
    assert!(
        err.contains(&format!(
            "(this server is {})",
            catalog::this_server().server
        )),
        "{err}"
    );
}

#[test]
fn a_module_that_needs_a_newer_core_schema_blocks_the_plan_up_front() {
    let mut root = module("tv.x.app", "1.0.0");
    let has = crate::core_schema().version;
    root.engines.insert("core".into(), (has + 1).to_string());
    let modules = vec![root];

    let err = planner(&modules).roots(&["tv.x.app"]).unwrap_err();

    assert_eq!(
        err.to_string(),
        format!(
            "'tv.x.app' requires core schema {} (this server's is {has})",
            has + 1
        )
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
    let modules = vec![CatalogModule {
        artifacts: vec![native],
        ..catalog::test_module("tv.x.app", "1.0.0")
    }];
    let err = planner(&modules)
        .roots(&["tv.x.app"])
        .unwrap_err()
        .to_string();
    assert_eq!(
        err,
        "'tv.x.app' is a native build, which this server no longer runs"
    );
}

#[test]
fn a_dependency_already_installed_in_range_is_not_reinstalled() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), Some("^1.0.0".into()))];
    let modules = vec![root, module("tv.x.lib", "1.2.0")];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([("tv.x.lib".to_string(), "1.1.0".to_string())]),
        Vec::new(),
    );
    p.roots(&["tv.x.app"]).unwrap();
    let order: Vec<&str> = p.plan.iter().map(|x| x.entry.id.as_str()).collect();
    assert_eq!(order, vec!["tv.x.app"]);
}

#[test]
fn a_registry_copy_that_misses_the_declared_range_is_refused_before_installing_it() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), Some("^2.0.0".into()))];
    let modules = vec![root, module("tv.x.lib", "1.0.0")];
    let err = planner(&modules)
        .roots(&["tv.x.app"])
        .unwrap_err()
        .to_string();
    assert_eq!(
        err,
        "'tv.x.app' needs tv.x.lib@^2.0.0 but the registry has 1.0.0"
    );
}

#[test]
fn an_optional_dependency_two_modules_name_is_offered_once() {
    let mut a = module("tv.x.a", "1.0.0");
    a.optional_dependencies = vec![("tv.x.vpn".into(), None)];
    let mut b = module("tv.x.b", "1.0.0");
    b.optional_dependencies = vec![("tv.x.vpn".into(), None)];
    let modules = vec![a, b, module("tv.x.vpn", "1.0.0")];
    let mut p = planner(&modules);
    p.roots(&["tv.x.a", "tv.x.b"]).unwrap();
    let (rows, _) = p.optional();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].get("for").and_then(Value::as_str), Some("tv.x.a"));
}

#[test]
fn the_extra_roots_join_the_plan_without_repeating_the_one_asked_for() {
    let requested = "tv.x.app".to_string();
    let include = vec![requested.clone(), "tv.x.extra".to_string()];
    assert_eq!(
        root_list(&requested, &include),
        vec!["tv.x.app", "tv.x.extra"]
    );
}

#[test]
fn a_plan_row_states_what_is_installed_and_what_was_asked_for() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), None)];
    let modules = vec![root, module("tv.x.lib", "1.0.0")];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([("tv.x.app".to_string(), "0.9.0".to_string())]),
        Vec::new(),
    );
    p.roots(&["tv.x.app"]).unwrap();
    let uploaded = installed_from(json!({ "kind": "upload", "installedAt": 0 }));
    let rows: Vec<Value> = p.plan.iter().map(|row| plan_row(row, &uploaded)).collect();
    assert_eq!(rows[0].get("id").and_then(Value::as_str), Some("tv.x.lib"));
    assert!(rows[0].get("installedVersion").unwrap().is_null());
    assert_eq!(
        rows[0].get("requested").and_then(Value::as_bool),
        Some(false)
    );
    assert_eq!(
        rows[1].get("installedVersion").and_then(Value::as_str),
        Some("0.9.0")
    );
    assert_eq!(
        rows[1].get("requested").and_then(Value::as_bool),
        Some(true)
    );
    assert_eq!(rows[1].get("size").and_then(Value::as_u64), Some(10));
    assert_eq!(rows[0]["installedElsewhere"], false);
    assert_eq!(rows[1]["installedElsewhere"], true);

    let brief = plan_brief(&p.plan);
    let first = &brief.as_array().unwrap()[0];
    assert_eq!(first.get("id").and_then(Value::as_str), Some("tv.x.lib"));
    assert!(first.get("installedVersion").is_none());
    assert_eq!(entry_brief(&modules[1]), *first);
}

fn installed_from(origin: Value) -> Origin {
    serde_json::from_value(origin).unwrap()
}

#[test]
fn a_plan_row_says_when_the_installed_copy_came_from_another_catalog() {
    let catalog = "https://theirs.example/modules.json";
    let modules = vec![CatalogModule {
        registry: catalog.into(),
        ..module("tv.x.app", "1.0.0")
    }];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([("tv.x.app".to_string(), "0.9.0".to_string())]),
        Vec::new(),
    );
    p.roots(&["tv.x.app"]).unwrap();
    let same = installed_from(json!({ "kind": "registry", "installedAt": 0, "registry": catalog }));
    let uploaded = installed_from(json!({ "kind": "upload", "installedAt": 0 }));

    let elsewhere = |origin| plan_row(&p.plan[0], origin)["installedElsewhere"].as_bool();

    assert_eq!(elsewhere(&same), Some(false));
    assert_eq!(elsewhere(&uploaded), Some(true));
}

#[test]
fn an_update_that_brings_a_module_that_is_not_installed_names_it() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), None)];
    let modules = vec![root, module("tv.x.lib", "1.0.0")];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([("tv.x.app".to_string(), "0.9.0".to_string())]),
        Vec::new(),
    );

    p.roots(&["tv.x.app"]).unwrap();

    assert_eq!(first_new(&p.plan), Some("tv.x.lib"));
}

#[test]
fn an_update_whose_dependencies_are_all_installed_brings_nothing_new() {
    let mut root = module("tv.x.app", "1.0.0");
    root.dependencies = vec![("tv.x.lib".into(), None)];
    let modules = vec![root, module("tv.x.lib", "1.0.0")];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([
            ("tv.x.app".to_string(), "0.9.0".to_string()),
            ("tv.x.lib".to_string(), "1.0.0".to_string()),
        ]),
        Vec::new(),
    );

    p.roots(&["tv.x.app"]).unwrap();

    assert_eq!(first_new(&p.plan), None);
}

#[test]
fn a_module_with_no_artifact_reports_no_size() {
    let bare = catalog::test_module("tv.x.app", "1.0.0");
    assert!(entry_brief(&bare).get("size").unwrap().is_null());
}

#[test]
fn optional_deps_are_offered_but_installed_ones_are_not() {
    let mut root = module("tv.x.app", "1.0.0");
    root.optional_dependencies = vec![("tv.x.vpn".into(), None), ("tv.x.already".into(), None)];
    let modules = vec![
        root,
        module("tv.x.vpn", "1.0.0"),
        module("tv.x.already", "1.0.0"),
    ];
    let mut p = Planner::with_present(
        &modules,
        HashMap::from([("tv.x.already".to_string(), "1.0.0".to_string())]),
        Vec::new(),
    );
    p.roots(&["tv.x.app"]).unwrap();
    let (rows, _) = p.optional();
    assert_eq!(rows.len(), 1);
    assert_eq!(rows[0].get("id").and_then(Value::as_str), Some("tv.x.vpn"));
    assert!(rows[0].get("point").unwrap().is_null());
}
