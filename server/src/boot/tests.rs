use std::net::TcpListener;
use std::path::Path;
use std::process::{Child, Command, Output, Stdio};
use std::time::Duration;

use kroma_config::Config;
use kroma_engine::services::demo::media;
use kroma_engine::services::server_key::RELAY_SETTING;
use kroma_engine::services::settings::Settings;
use kroma_pass::Identity;
use serde_json::json;

use super::{startup, tracing};

const ALONE: &str = "KROMA_BOOT_TEST_ALONE";

/// `test` again in a process of its own, since a boot settles what a process
/// has one of. `None` in that process.
fn alone(test: &str) -> Option<Command> {
    if std::env::var_os(ALONE).is_some() {
        return None;
    }
    let mut again = Command::new(std::env::current_exe().unwrap());
    let test = format!("boot::tests::{test}");
    again
        .args(["--exact", &test, "--nocapture"])
        .env(ALONE, "1")
        .stdout(Stdio::piped());
    Some(again)
}

fn free_port() -> String {
    let holding = TcpListener::bind("127.0.0.1:0").unwrap();
    holding.local_addr().unwrap().port().to_string()
}

fn written_demo(home: &Path) {
    for title in media::plan() {
        let film = home.join("demo-media").join(title.rel);
        std::fs::create_dir_all(film.parent().unwrap()).unwrap();
        std::fs::write(film, "").unwrap();
    }
}

fn cut_off_with_a_relay(home: &Path) -> kroma_db::Pool {
    let db = kroma_db::init(&home.join("kroma.db")).unwrap();
    let settings = Settings::load(&db);
    let key = Identity::from_seed(&[4; 32]).unwrap().public();
    let relay =
        json!({ "name": "eu1", "address": "eu1.kroma.test:443", "key": key, "sealed": true });
    let way = json!({ "pass": "a pass", "zone": "kroma.test", "relays": [relay] });
    let rules = json!({ "defaultAction": "block", "rules": [] });
    settings.set_internal(&db, "networkRules", rules).unwrap();
    settings.set_internal(&db, RELAY_SETTING, way).unwrap();
    db
}

fn stopped_once_healthy(server: Child, port: &str) -> Output {
    let health = format!("http://127.0.0.1:{port}/api/health");
    let is_healthy = || {
        kroma_http::Loopback::new()
            .get(&health)
            .is_ok_and(|told| told.status == 200)
    };
    let tries = (0..300).take_while(|_| !is_healthy());
    tries.for_each(|_| std::thread::sleep(Duration::from_millis(100)));
    std::thread::sleep(Duration::from_secs(1));

    Command::new("kill")
        .args(["-TERM", &server.id().to_string()])
        .status()
        .unwrap();
    server.wait_with_output().unwrap()
}

#[test]
fn a_server_serves_what_its_folder_holds_under_its_rules_until_it_is_told_to_stop() {
    let test = "a_server_serves_what_its_folder_holds_under_its_rules_until_it_is_told_to_stop";
    let Some(mut server) = alone(test) else {
        return crate::main().unwrap();
    };
    let home = kroma_testing::temp_dir("boot-whole");
    let port = free_port();
    written_demo(home.path());
    let db = cut_off_with_a_relay(home.path());
    server
        .env("KROMA_DATA_DIR", home.path())
        .env("KROMA_HOST", "127.0.0.1")
        .env("KROMA_PORT", &port)
        .env("KROMA_HTTPS", "1")
        .env("KROMA_HTTPS_PORT", free_port());

    let ended = stopped_once_healthy(server.spawn().unwrap(), &port);

    let said = String::from_utf8_lossy(&ended.stdout);
    assert!(ended.status.success(), "{said}");
    assert!(
        said.contains(&format!("KROMA listening on http://127.0.0.1:{port}")),
        "{said}"
    );
    assert!(said.contains("shutdown signal received"), "{said}");
    assert_eq!(kroma_db::counts(&db).unwrap(), (2, 8, 2));
    let refused = "SELECT count(*) > 0 FROM network_flows_daily WHERE host = 'eu1.kroma.test' AND verdict = 'blocked'";
    assert!(db.value::<bool>(refused, []).unwrap(), "{said}");
}

#[test]
fn a_machine_with_neither_ffprobe_nor_curl_is_told_what_it_goes_without() {
    let test = "a_machine_with_neither_ffprobe_nor_curl_is_told_what_it_goes_without";
    let Some(mut bare) = alone(test) else {
        let _written_before_the_end = tracing::init_tracing(Path::new("/dev/null/logs"));
        assert!(!startup::announce(&Config::default()));
        return;
    };

    let ended = bare.env("PATH", "").output().unwrap();

    let said = String::from_utf8_lossy(&ended.stdout);
    assert!(ended.status.success(), "{said}");
    assert!(said.contains("ffprobe not found"), "{said}");
    assert!(said.contains("`curl` was not found"), "{said}");
}
