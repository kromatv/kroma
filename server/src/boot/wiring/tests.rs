use axum::Router;
use kroma_engine::infra::probe::Ffprobe;
use kroma_module_host::HostCtx;
use serde_json::json;

use super::*;
use crate::api::test_support::{TestApp, installed_module, test_app};

const PROVIDER: &str = "tv.kroma.wiring-provider";
const SILENT: &str = "tv.kroma.wiring-silent";

fn origin(t: &TestApp, module: &str, official: bool) {
    let dir = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR);
    let origin = json!({ "kind": "registry", "url": null, "installedAt": 1, "official": official });
    std::fs::write(dir.join(module).join("origin.json"), origin.to_string()).unwrap();
}

fn turn_off(t: &TestApp, module: &str) {
    kroma_engine::modules::set_module_enabled(&t.state.settings, &t.state.db, module, false);
}

fn wired(t: &TestApp) -> ModuleWiring {
    let parts = Parts {
        config: t.state.config.clone(),
        ffprobe: Ffprobe::absent(),
        db: t.state.db.clone(),
        settings: t.state.settings.clone(),
    };
    wiring(&t.supervisor, &parts)
}

#[tokio::test]
async fn a_module_is_turned_on_until_its_setting_turns_it_off() {
    let t = test_app();
    let enabled = enabled_in(&t.state.settings);
    let before = enabled("tv.kroma.state-off");

    turn_off(&t, "tv.kroma.state-off");

    assert!(before);
    assert!(!enabled("tv.kroma.state-off"));
    assert!(enabled("tv.kroma.state-on"));
}

#[test]
fn the_importers_the_home_rows_and_the_faces_are_asked_through_their_points() {
    let t = test_app();
    let nobody: Contributions = Arc::new(|_| Vec::new());

    let services = point_services(&t.supervisor, &nobody);

    let ids: Vec<_> = services.iter().map(|(id, _)| *id).collect();
    let expected = [TypeId::of::<Importers>(), TypeId::of::<HomeRows>(), TypeId::of::<Faces>()];
    assert_eq!(ids, expected);
}

#[tokio::test]
async fn a_transcriber_is_there_once_a_module_answering_the_point_runs() {
    let t = test_app();
    let client = kroma_module_host::service::<TranscriberClient>(&*t.state).unwrap();
    installed_module(
        &t,
        PROVIDER,
        r#", "contributes": [{ "point": "transcriber" }]"#,
    );
    let installed = client.available();

    t.supervisor.stand_in(PROVIDER, Router::new());

    assert!(
        !installed,
        "an installed module that does not run answers nothing"
    );
    assert!(client.available());
    assert_eq!(t.state.contributions(TRANSCRIBER)[0].module_id, PROVIDER);
}

#[test]
fn only_a_module_the_official_catalog_listed_is_named_as_one() {
    let t = test_app();
    for (module, official) in [(PROVIDER, true), (SILENT, false)] {
        installed_module(&t, module, "");
        origin(&t, module, official);
    }

    let official = (wired(&t).official_modules)();

    assert_eq!(official, [PROVIDER]);
}

#[test]
fn a_network_is_offered_by_the_modules_that_contribute_one_and_are_turned_on() {
    let t = test_app();
    installed_module(&t, SILENT, "");
    installed_module(&t, PROVIDER, r#", "contributes": [{ "point": "network" }]"#);
    let providers = wired(&t).network_providers;
    let on = providers();

    turn_off(&t, PROVIDER);

    assert_eq!(on, [PROVIDER]);
    assert!(providers().is_empty());
}

#[test]
fn the_ports_a_module_listens_on_and_what_it_may_reach_are_what_its_manifest_declares() {
    let t = test_app();
    let listens =
        r#", "permissions": { "net": { "listen": [{ "purpose": "peers", "port": 51413 }] } }"#;
    installed_module(&t, PROVIDER, listens);
    let wired = wired(&t);

    let listeners = (wired.network_listeners)();

    assert_eq!(listeners[0].purpose, "peers");
    assert_eq!((wired.permissions)(PROVIDER).unwrap().net.listen, listeners);
    assert!((wired.permissions)(SILENT).is_none());
}
