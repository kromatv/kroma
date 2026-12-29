use super::{
    install_verified, may_reinstall, reinstall, run_unattended, Asked, Chosen, Terms, Told, KIB,
};
use crate::artifact::Verified;
use crate::catalog::{CatalogModule, Declaration};
use crate::events::Op;
use crate::plan::Planner;
use crate::test_support::{installed_module, offered, test_app};
use kroma_module_manifest::Declared;
use kroma_module_supervisor::{Accept, AsksForMore, Origin};

#[tokio::test]
async fn verified_bytes_that_are_not_a_bundle_install_nothing() {
    let t = test_app();
    let verified = Verified {
        id: "com.example.demo".into(),
        official: false,
        registry: String::new(),
        declaration: Declaration::default(),
        url: "https://x/demo.kmod".into(),
        bytes: b"not a bundle".to_vec(),
        signer: None,
    };

    let installed = install_verified(&t.supervisor, verified, Terms::default()).await;

    assert!(installed.is_err());
}

#[tokio::test]
async fn an_unattended_plan_that_brings_a_module_this_server_lacks_installs_nothing() {
    let t = test_app();
    let modules = [offered("0.7.0")];
    let mut planner = Planner::new(&t.state, &modules);
    planner.roots(&["tv.kroma.torrents"]).unwrap();
    let op = Op::begin(&t.state, "update", "", serde_json::Value::Null);

    let held = run_unattended(&t.supervisor, &op, &planner.plan).await;

    let held = held.unwrap_err();
    assert!(held.downcast_ref::<AsksForMore>().is_some(), "{held:#}");
    assert!(t.supervisor.installed_manifests().is_empty());
}

#[tokio::test]
async fn an_unattended_plan_does_not_replace_a_module_no_catalog_installed() {
    let t = test_app();
    installed_module(&t, "tv.kroma.torrents", r#", "library": true"#);
    let modules = [offered("0.7.0")];
    let mut planner = Planner::new(&t.state, &modules);
    planner.roots(&["tv.kroma.torrents"]).unwrap();
    let op = Op::begin(&t.state, "update", "", serde_json::Value::Null);

    let held = run_unattended(&t.supervisor, &op, &planner.plan).await;

    let held = held.unwrap_err();
    assert!(held.downcast_ref::<AsksForMore>().is_some(), "{held:#}");
    assert_eq!(t.supervisor.installed_manifests()[0].version, "1.0.0");
}

#[tokio::test]
async fn an_unattended_plan_does_not_move_a_module_kept_at_its_version() {
    let t = test_app();
    installed_module(&t, "tv.kroma.torrents", r#", "library": true"#);
    let dir = t.state.config.data_dir.join("installed/tv.kroma.torrents");
    let record = r#"{ "kind": "registry", "installedAt": 0, "official": true, "held": true }"#;
    std::fs::write(dir.join("origin.json"), record).unwrap();
    let modules = [official("0.7.0").0];
    let mut planner = Planner::new(&t.state, &modules);
    planner.roots(&["tv.kroma.torrents"]).unwrap();
    let op = Op::begin(&t.state, "update", "", serde_json::Value::Null);

    let kept = run_unattended(&t.supervisor, &op, &planner.plan).await;

    let why = "it needs 'tv.kroma.torrents' 0.7.0, and that module is kept at the version it is at";
    assert_eq!(kept.unwrap_err().to_string(), why);
}

#[tokio::test]
async fn a_module_that_is_not_installed_is_refused_before_anything_is_fetched() {
    let t = test_app();

    let refused = reinstall(&t.state, &t.supervisor, "tv.kroma.absent").await;

    assert_eq!(
        refused.unwrap_err().to_string(),
        "'tv.kroma.absent' is not installed or its manifest is unreadable"
    );
}

fn origin(record: serde_json::Value) -> Origin {
    serde_json::from_value(record).unwrap()
}

fn official(version: &str) -> (CatalogModule, Origin) {
    let entry = CatalogModule {
        official: true,
        ..offered(version)
    };
    let record = serde_json::json!({ "kind": "registry", "installedAt": 0, "official": true });
    (entry, origin(record))
}

#[test]
fn a_reinstall_that_would_downgrade_the_module_is_refused() {
    let (entry, came_from) = official("1.0.0");

    let refused = may_reinstall(&entry, "1.2.0", &came_from).unwrap_err();

    assert!(
        refused.to_string().contains("would downgrade it"),
        "{refused:#}"
    );
}

#[test]
fn a_reinstall_from_another_catalog_than_the_one_it_came_from_is_refused() {
    let uploaded = origin(serde_json::json!({ "kind": "upload", "installedAt": 0 }));

    let refused = may_reinstall(&offered("1.0.0"), "1.0.0", &uploaded).unwrap_err();

    assert!(
        refused.to_string().contains("did not come from"),
        "{refused:#}"
    );
}

#[test]
fn a_reinstall_of_the_same_version_from_its_own_catalog_goes_ahead() {
    let (entry, came_from) = official("1.0.0");

    assert!(may_reinstall(&entry, "1.0.0", &came_from).is_ok());
}

#[test]
fn an_install_someone_is_looking_at_takes_exactly_what_its_row_showed() {
    let accepted = Terms::default().accept(Declared::default());

    assert!(matches!(accepted, Accept::Exactly(_)));
}

#[test]
fn an_install_nobody_is_looking_at_takes_no_more_than_is_installed_and_its_row_showed() {
    let accepted = Asked::ByNobody.terms("a").accept(Declared::default());

    assert!(matches!(accepted, Accept::NoWider(Some(_))));
}

fn told(total: Option<u64>, received: &[u64]) -> Vec<u64> {
    let told = Told::default();
    let due = received.iter().filter(|count| told.is_due(**count, total));
    due.copied().collect()
}

#[test]
fn a_download_is_told_every_hundredth_and_at_its_last_byte() {
    let hundredth = 1024 * KIB;
    let counts = [
        0,
        hundredth - 1,
        hundredth,
        hundredth + 1,
        2 * hundredth,
        100 * hundredth - 1,
        100 * hundredth,
    ];

    let told = told(Some(100 * hundredth), &counts);

    assert_eq!(
        told,
        [
            hundredth,
            2 * hundredth,
            100 * hundredth - 1,
            100 * hundredth
        ]
    );
}

#[test]
fn a_small_download_is_told_every_64_kib_and_one_of_unknown_size_every_512() {
    let counts = [64 * KIB - 1, 64 * KIB, 512 * KIB - 1, 512 * KIB];

    assert_eq!(told(Some(1024 * KIB), &counts), [64 * KIB, 512 * KIB - 1]);
    assert_eq!(told(None, &counts), [512 * KIB]);
}

#[test]
fn only_the_module_that_was_asked_for_is_kept_and_may_put_its_data_back() {
    let asked = Asked::For(Chosen {
        id: "tv.kroma.torrents",
        held: true,
        rewinds_data: true,
    });

    assert_eq!(
        asked.terms("tv.kroma.torrents"),
        Terms {
            unattended: false,
            held: true,
            rewinds_data: true
        }
    );
    assert_eq!(asked.terms("tv.kroma.vpn"), Terms::default());
}
