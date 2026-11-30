use kroma::testing::{FakeUpstream, Received};
use serde_json::json;

use super::*;
use crate::torrents::State;

fn sabnzbd<R: Into<kroma::http::Response>>(
    answer: impl Fn(&Received) -> R + Send + Sync + 'static,
) -> FakeUpstream {
    FakeUpstream::new().get("/api", answer)
}

fn client(s: &FakeUpstream) -> Sabnzbd {
    Sabnzbd::new(&ClientDef {
        url: format!("{}/", s.url()),
        api_key: "key".into(),
    })
}

fn mode(call: &Received) -> String {
    call.query("mode").unwrap_or_default()
}

fn usenet(url: &str, name: &str, label: &str) -> AddArgs {
    AddArgs {
        protocol: USENET.to_owned(),
        magnet_or_url: url.to_owned(),
        name: name.to_owned(),
        label: label.to_owned(),
        ..AddArgs::default()
    }
}

fn removal(client_ref: &str, delete_data: bool) -> Removal {
    Removal {
        client_ref: client_ref.to_owned(),
        delete_data,
    }
}

fn healthy(call: &Received) -> Value {
    match mode(call).as_str() {
        "version" => json!({ "version": "4.3.2" }),
        "addurl" => json!({ "status": true, "nzo_ids": ["SABnzbd_nzo_a"] }),
        _ => json!({ "queue": { "slots": [] }, "history": { "slots": [] } }),
    }
}

#[test]
fn test_reports_the_version_and_checks_the_key() {
    let s = sabnzbd(healthy);

    assert_eq!(client(&s).test().unwrap(), "SABnzbd 4.3.2");

    let seen = s.requests();
    assert_eq!((seen[0].path(), mode(&seen[0]).as_str()), ("/api", "version"));
    assert_eq!(mode(&seen[1]), "queue");
    assert_eq!(seen[1].query("limit").as_deref(), Some("0"));
    assert_eq!(seen[1].query("apikey").as_deref(), Some("key"));
}

#[test]
fn a_rejected_key_is_an_error() {
    let s = sabnzbd(|call| match mode(call).as_str() {
        "version" => json!({ "version": "4.3.2" }),
        _ => json!({ "status": false, "error": "API Key Incorrect" }),
    });

    let err = client(&s).test().unwrap_err().to_string();

    assert_eq!(err, "SABnzbd: API Key Incorrect");
}

#[test]
fn a_missing_key_never_reaches_the_server() {
    let s = sabnzbd(healthy);
    let engine = Sabnzbd::new(&ClientDef {
        url: s.url(),
        api_key: " ".into(),
    });

    assert!(engine.test().is_err());
    assert!(s.requests().is_empty());
}

#[test]
fn add_sends_the_link_the_name_and_the_category() {
    let s = sabnzbd(healthy);

    let id = client(&s).add(&usenet("http://idx/get.nzb", "The.Film", "kroma")).unwrap();

    assert_eq!(id, "SABnzbd_nzo_a");
    let sent = &s.requests()[0];
    assert_eq!(mode(sent), "addurl");
    assert_eq!(sent.query("nzbname").as_deref(), Some("The.Film"));
    assert_eq!(sent.query("cat").as_deref(), Some("kroma"));
}

#[test]
fn add_uses_the_default_category_when_there_is_no_label() {
    let s = sabnzbd(healthy);

    client(&s).add(&usenet("http://idx/get.nzb", "", "")).unwrap();

    let sent = &s.requests()[0];
    assert_eq!(sent.query("cat").as_deref(), Some("*"));
    assert_eq!(sent.query("nzbname"), None);
}

#[test]
fn add_refuses_a_torrent_and_an_unlabelled_release() {
    let s = sabnzbd(healthy);

    for protocol in ["torrent", ""] {
        let args = AddArgs {
            protocol: protocol.to_owned(),
            ..usenet("magnet:?xt=urn:btih:AB", "", "")
        };

        let err = client(&s).add(&args).unwrap_err().to_string();

        assert_eq!(err, "SABnzbd downloads usenet releases only, this one is torrent");
    }
    assert!(s.requests().is_empty());
}

#[test]
fn add_fails_when_the_server_hands_back_no_id() {
    let s = sabnzbd(|_| json!({ "status": false, "nzo_ids": [] }));

    let err = client(&s).add(&usenet("http://idx/get.nzb", "", "")).unwrap_err();

    assert_eq!(err.to_string(), "SABnzbd did not accept the NZB");
}

#[test]
fn status_reads_the_queue_first() {
    let s = sabnzbd(|_| {
        r#"{"queue":{"kbpersec":"2.0","slots":[{"nzo_id":"n","status":"Downloading","filename":"A","mb":"10","mbleft":"5"}]}}"#
    });

    let job = client(&s).status("n").unwrap().unwrap();

    assert_eq!(job.state, State::Downloading);
    assert_eq!(job.progress, 0.5);
    assert_eq!(s.requests().len(), 1);
    assert_eq!(s.requests()[0].query("nzo_ids").as_deref(), Some("n"));
}

#[test]
fn status_falls_through_to_the_history() {
    let s = sabnzbd(|call| match mode(call).as_str() {
        "history" => json!({ "history": { "slots": [{ "nzo_id": "n", "status": "Repairing", "name": "A" }] } }),
        _ => json!({ "queue": { "slots": [] } }),
    });

    let job = client(&s).status("n").unwrap().unwrap();

    assert_eq!(job.state, State::Processing);
}

#[test]
fn status_is_none_for_a_job_in_neither() {
    let s = sabnzbd(healthy);

    assert_eq!(client(&s).status("gone").unwrap(), None);
}

#[test]
fn the_lifecycle_verbs_hit_their_endpoints() {
    let s = sabnzbd(|_| json!({ "status": true, "nzo_ids": ["n"] }));
    let engine = client(&s);

    engine.pause("n").unwrap();
    engine.resume("n").unwrap();
    engine.remove(&removal("n", true)).unwrap();

    let seen: Vec<_> = s
        .requests()
        .iter()
        .map(|call| (mode(call), call.query("name"), call.query("value"), call.query("del_files")))
        .collect();
    assert_eq!(seen[0], ("queue".into(), Some("pause".into()), Some("n".into()), None));
    assert_eq!(seen[1].1.as_deref(), Some("resume"));
    assert_eq!(seen[2], ("queue".into(), Some("delete".into()), Some("n".into()), Some("1".into())));
    assert_eq!(seen[3], ("history".into(), Some("delete".into()), Some("n".into()), Some("1".into())));
}

#[test]
fn removing_a_job_the_server_does_not_know_is_not_an_error() {
    let s = sabnzbd(|_| json!({ "status": false, "nzo_ids": [] }));

    client(&s).remove(&removal("gone", false)).unwrap();

    assert_eq!(s.requests()[1].query("del_files").as_deref(), Some("0"));
}
