use super::*;
use crate::test_support::offered;
use kroma_module_manifest::{Dependency, Permissions};

#[test]
fn a_peer_moving_past_a_dependents_range_strands_it() {
    let installed = [
        module("tv.kroma.torrents", &[]),
        module(
            "tv.kroma.acquisition",
            &[("tv.kroma.torrents", Some("^0.3.0"))],
        ),
    ];

    let candidate = offered("0.6.6");
    let stranded = stranded_by(&installed, &|_| true, &candidate);

    let stranded: Vec<&str> = stranded.iter().map(|m| m.id.as_str()).collect();
    assert_eq!(stranded, ["tv.kroma.acquisition"]);
}

#[test]
fn a_floor_the_candidate_clears_strands_nobody() {
    let installed = [
        module("tv.kroma.torrents", &[]),
        module(
            "tv.kroma.acquisition",
            &[("tv.kroma.torrents", Some(">=0.3.0"))],
        ),
    ];

    let candidate = offered("0.6.6");
    let stranded = stranded_by(&installed, &|_| true, &candidate);

    assert!(stranded.is_empty());
}

#[test]
fn a_dependent_that_is_disabled_is_not_stranded() {
    let installed = [
        module("tv.kroma.torrents", &[]),
        module(
            "tv.kroma.acquisition",
            &[("tv.kroma.torrents", Some("^0.3.0"))],
        ),
    ];

    let candidate = offered("0.6.6");
    let stranded = stranded_by(&installed, &|_| false, &candidate);

    assert!(stranded.is_empty());
}

#[test]
fn a_dependency_declared_with_no_range_accepts_every_version() {
    let installed = [
        module("tv.kroma.torrents", &[]),
        module("tv.kroma.acquisition", &[("tv.kroma.torrents", None)]),
    ];

    let candidate = offered("9.9.9");
    let stranded = stranded_by(&installed, &|_| true, &candidate);

    assert!(stranded.is_empty());
}

#[test]
fn a_newer_version_this_server_can_take_is_updated_to() {
    assert!(takes_update(&offered("0.7.0"), "0.6.6"));
}

#[test]
fn a_newer_version_this_server_is_too_old_for_is_skipped() {
    let mut blocked = offered("0.7.0");
    blocked.engines.insert("server".into(), ">=999.0.0".into());

    assert!(!takes_update(&blocked, "0.6.6"));
}

#[test]
fn a_newer_version_that_needs_a_newer_core_schema_is_skipped() {
    let mut blocked = offered("0.7.0");
    let newer = crate::core_schema().version + 1;
    blocked.engines.insert("core".into(), newer.to_string());

    assert!(!takes_update(&blocked, "0.6.44"));
}

#[test]
fn a_newer_version_built_for_another_manifest_schema_is_skipped() {
    let blocked = CatalogModule {
        schema_version: 0,
        ..offered("0.7.0")
    };

    assert!(!takes_update(&blocked, "0.6.6"));
}

fn module(id: &str, deps: &[(&str, Option<&str>)]) -> ModuleManifest {
    let mut m = ModuleManifest::new(id, id, "1.0.0");
    m.dependencies = deps
        .iter()
        .map(|(dep, range)| Dependency {
            id: (*dep).to_string(),
            version: range.map(str::to_string),
        })
        .collect();
    m
}

fn at(id: &str, version: &str) -> ModuleManifest {
    ModuleManifest::new(id, id, version)
}

fn reviewed(
    installed: &[ModuleManifest],
    modules: &[CatalogModule],
    only: Option<&[String]>,
) -> (Vec<(String, String)>, UpdateOutcome) {
    let mut outcome = UpdateOutcome::default();
    let updates = Review::new(installed, modules, &|_| true).updates(only, &mut outcome);
    let moves = updates
        .iter()
        .map(|u| (u.from.to_string(), u.entry.version.clone()))
        .collect();
    (moves, outcome)
}

fn moves(from: &str, to: &str) -> Vec<(String, String)> {
    vec![(from.to_string(), to.to_string())]
}

#[test]
fn a_module_whose_catalog_has_a_newer_version_is_updated() {
    let installed = [
        at("tv.kroma.torrents", "0.6.6"),
        at("com.example.own", "1.0.0"),
    ];

    let (updates, outcome) = reviewed(&installed, &[offered("0.7.0")], None);

    assert_eq!(updates, moves("0.6.6", "0.7.0"));
    assert!(outcome.failed.is_empty() && outcome.needs_consent.is_empty());
}

#[test]
fn a_module_that_was_not_asked_for_is_left_alone() {
    let installed = [at("tv.kroma.torrents", "0.6.6")];
    let only = ["tv.kroma.vpn".to_string()];

    let (updates, outcome) = reviewed(&installed, &[offered("0.7.0")], Some(&only));

    assert!(updates.is_empty() && outcome.failed.is_empty());
}

#[test]
fn a_module_that_is_the_only_one_asked_for_is_updated() {
    let installed = [at("tv.kroma.torrents", "0.6.6")];
    let only = ["tv.kroma.torrents".to_string()];

    let (updates, _) = reviewed(&installed, &[offered("0.7.0")], Some(&only));

    assert_eq!(updates, moves("0.6.6", "0.7.0"));
}

#[test]
fn a_module_that_starts_programs_is_updated_before_the_ones_that_do_not() {
    let mut torrents = at("tv.kroma.torrents", "0.6.6");
    torrents.permissions = Some(Permissions {
        run: vec!["rqbit".to_string()],
        ..Default::default()
    });
    let installed = [at("tv.kroma.mdns", "0.1.0"), at("tv.kroma.scene", "0.2.0"), torrents];
    let of = |id: &str| CatalogModule { id: id.to_string(), ..offered("0.7.0") };
    let modules = [of("tv.kroma.mdns"), of("tv.kroma.scene"), of("tv.kroma.torrents")];

    let (updates, _) = reviewed(&installed, &modules, None);

    let from: Vec<&str> = updates.iter().map(|(from, _)| from.as_str()).collect();
    assert_eq!(from, ["0.6.6", "0.1.0", "0.2.0"]);
}

#[test]
fn an_update_that_would_strand_a_dependent_fails_and_names_it() {
    let needs = module(
        "tv.kroma.acquisition",
        &[("tv.kroma.torrents", Some("^0.6.0"))],
    );
    let installed = [at("tv.kroma.torrents", "0.6.6"), needs];

    let (updates, outcome) = reviewed(&installed, &[offered("0.7.0")], None);

    assert!(updates.is_empty());
    assert_eq!(outcome.failed[0].id, "tv.kroma.torrents");
    assert_eq!(
        outcome.failed[0].error,
        "tv.kroma.acquisition needs a version of 'tv.kroma.torrents' this one is not: \
         update tv.kroma.acquisition first, or raise its range"
    );
}

#[test]
fn an_update_that_asks_for_more_waits_for_an_operator() {
    let mut wider = offered("0.7.0");
    wider.declaration.permissions = Some(Permissions {
        run: vec!["ffmpeg".to_string()],
        ..Default::default()
    });
    let installed = [at("tv.kroma.torrents", "0.6.6")];

    let (updates, outcome) = reviewed(&installed, &[wider], None);

    assert!(updates.is_empty());
    assert_eq!(outcome.needs_consent, ["tv.kroma.torrents"]);
}

#[test]
fn an_outcome_says_what_moved_what_waits_and_what_failed() {
    let entry = offered("0.7.0");
    let update = || Update {
        entry: &entry,
        from: "0.6.6",
    };
    let asks = AsksForMore {
        id: "tv.kroma.torrents".into(),
    };
    let mut outcome = UpdateOutcome::default();

    outcome.record(update(), Ok(()));
    outcome.record(update(), Err(asks.into()));
    let before = outcome.failure();
    outcome.record(
        update(),
        Err(anyhow::anyhow!("no room").context("unpacking")),
    );

    assert_eq!(
        (
            outcome.updated[0].from.as_str(),
            outcome.updated[0].to.as_str()
        ),
        ("0.6.6", "0.7.0")
    );
    assert_eq!(outcome.needs_consent, ["tv.kroma.torrents"]);
    assert_eq!(outcome.failed[0].error, "unpacking: no room");
    assert_eq!(
        (before, outcome.failure()),
        (None, Some("1 update(s) failed".into()))
    );
}

#[test]
fn a_module_kept_at_its_version_is_not_updated_even_when_it_is_asked_for() {
    let installed = [module("tv.kroma.torrents", &[])];
    let modules = [offered("9.9.9")];
    let review = Review {
        held: &|id| id == "tv.kroma.torrents",
        ..Review::new(&installed, &modules, &|_| true)
    };
    let mut outcome = UpdateOutcome::default();

    let updates = review.updates(Some(&["tv.kroma.torrents".to_string()]), &mut outcome);

    assert!(updates.is_empty());
    assert!(outcome.failed.is_empty() && outcome.needs_consent.is_empty());
}
