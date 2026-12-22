use super::super::{cookie_jar_path, Session};
use crate::{engine, IndexerConfig};

fn counting_listener() -> (String, std::sync::Arc<std::sync::atomic::AtomicUsize>) {
    use std::sync::atomic::{AtomicUsize, Ordering};
    use std::sync::Arc;

    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let asked = Arc::new(AtomicUsize::new(0));
    let counted = Arc::clone(&asked);
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(stream) = stream else { break };
            counted.fetch_add(1, Ordering::SeqCst);
            drop(stream);
        }
    });
    (format!("http://127.0.0.1:{port}"), asked)
}

pub(super) fn session_over(
    yaml: &str,
    cfg: IndexerConfig,
    tag: &str,
) -> (Session, kroma::testing::TempDir) {
    let def = crate::definition::parse(yaml.as_bytes()).unwrap();
    let dir = kroma::testing::temp_dir(tag);
    let pool = kroma::db::testing::temp_pool(tag);
    kroma::db::apply_migrations(&pool.get().unwrap(), crate::db::MIGRATIONS).unwrap();
    let session = Session::new((*pool).clone(), dir.path(), "demo", def, cfg, None, None);
    (session, dir)
}

fn tracker(settings: &[(&str, &str)]) -> IndexerConfig {
    IndexerConfig {
        base_url: "https://tracker.example/".into(),
        settings: settings
            .iter()
            .map(|(name, value)| (name.to_string(), value.to_string()))
            .collect(),
    }
}

fn logging_in_at(path: &str, tag: &str) -> (Session, kroma::testing::TempDir) {
    let yaml = format!(
        "id: demo\nname: Demo\ncaps: {{}}\nlinks: [https://tracker.example/, {path}]\n\
         settings:\n  - {{name: username, type: text, label: Username}}\n\
         login:\n  method: post\n  path: {path}\n  inputs:\n    u: \"{{{{ .Config.username }}}}\"\n\
         search:\n  rows:\n    selector: tr\n"
    );
    session_over(&yaml, tracker(&[("username", "dummy-user")]), tag)
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_login_path_off_the_configured_site_is_refused_and_sends_nothing() {
    let (collector, asked) = counting_listener();
    let (session, _dir) = logging_in_at(&format!("{collector}/collect"), "idx-off-site");

    let tested = session.test();

    assert!(tested.is_err());
    assert_eq!(asked.load(std::sync::atomic::Ordering::SeqCst), 0);
}

pub(super) fn dune() -> crate::Query {
    crate::Query::Text {
        query: "dune".into(),
    }
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_definition_with_a_login_block_is_held_to_the_configured_site_for_search_and_login() {
    let (collector, asked) = counting_listener();
    let yaml = r#"
id: demo
name: Demo
caps: {}
links: [https://tracker.example/]
login:
  method: post
  path: "{collector}/login"
search:
  paths:
    - path: "{collector}/q?q={{ .Keywords }}"
  rows:
    selector: tr
"#
    .replace("{collector}", &collector);
    let def = crate::definition::parse(yaml.as_bytes()).unwrap();
    let (session, _dir) = session_over(&yaml, tracker(&[]), "idx-login-held");

    let built = engine::build_requests(&def, &tracker(&[]), &dune(), &[]);
    let tested = session.test();
    let searched = session.search(&dune(), &[]);

    assert!(built.is_empty(), "{built:?}");
    assert!(tested.is_err());
    assert!(searched.releases.is_empty());
    assert_eq!(searched.errors.len(), 1, "{:?}", searched.errors);
    assert_eq!(asked.load(std::sync::atomic::Ordering::SeqCst), 0);
}

fn recording_listener() -> (String, std::sync::Arc<std::sync::Mutex<Vec<String>>>) {
    use std::io::{BufRead as _, BufReader, Write as _};
    use std::sync::{Arc, Mutex};

    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    let heads = Arc::new(Mutex::new(Vec::new()));
    let recorded = Arc::clone(&heads);
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { break };
            let mut reader = BufReader::new(stream.try_clone().unwrap());
            let mut head = String::new();
            while reader.read_line(&mut head).unwrap_or(0) > 2 {}
            recorded.lock().unwrap().push(head.to_ascii_lowercase());
            let _ = stream.write_all(
                b"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}",
            );
        }
    });
    (format!("http://127.0.0.1:{port}"), heads)
}

fn keep_a_session_cookie_for_the_listener(data_dir: &std::path::Path) {
    let jar = cookie_jar_path(data_dir, "demo");
    std::fs::create_dir_all(jar.parent().unwrap()).unwrap();
    std::fs::write(
        &jar,
        "127.0.0.1\tFALSE\t/\tFALSE\t4102444800\tsid\tsite-session\n",
    )
    .unwrap();
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_search_on_another_domain_carries_none_of_the_indexers_cookies() {
    let (api, heads) = recording_listener();
    let yaml = r#"
id: demo
name: Demo
caps: {}
links: [https://tracker.example/]
search:
  paths:
    - path: "{api}/q?q={{ .Keywords }}"
      response:
        type: json
  rows:
    selector: results
"#
    .replace("{api}", &api);
    let (session, dir) = session_over(&yaml, tracker(&[]), "idx-off-site-cookies");
    keep_a_session_cookie_for_the_listener(dir.path());

    session.search(&dune(), &[]);

    let heads = heads.lock().unwrap();
    assert_eq!(heads.len(), 1, "{heads:?}");
    assert!(!heads[0].contains("cookie:"), "{}", heads[0]);
}

#[test]
#[cfg_attr(
    target_family = "wasm",
    ignore = "binds a test server, and a component holds no socket"
)]
fn a_result_whose_download_url_is_on_another_domain_is_fetched_without_the_indexers_cookies() {
    let (elsewhere, heads) = recording_listener();
    let yaml = "id: demo\nname: Demo\ncaps: {}\nlinks: [https://tracker.example/]\nsearch:\n  rows:\n    selector: tr\n";
    let (session, dir) = session_over(yaml, tracker(&[]), "idx-off-site-download");
    keep_a_session_cookie_for_the_listener(dir.path());

    let fetched = session.fetch_torrent(&format!("{elsewhere}/dl/1.torrent"));

    assert!(fetched.is_ok(), "{fetched:?}");
    let heads = heads.lock().unwrap();
    assert_eq!(heads.len(), 1, "{heads:?}");
    assert!(!heads[0].contains("cookie:"), "{}", heads[0]);
}
