#![cfg(not(target_family = "wasm"))]

use std::time::{Duration, Instant};

use kroma_nzbget::torrents::{AddArgs, Client, Removal, State, Status};
use kroma_nzbget::{NzbGet, PROTOCOL};

const NEEDS: &str = "needs a running NZBGet with a news server: set KROMA_TEST_NZBGET_URL, KROMA_TEST_NZBGET_USER, KROMA_TEST_NZBGET_PASSWORD and KROMA_TEST_NZB_BASE";

fn env(name: &str) -> String {
    std::env::var(name).unwrap_or_else(|_| panic!("{NEEDS}"))
}

fn nzbget(password: &str) -> NzbGet {
    NzbGet::new(&Client {
        url: env("KROMA_TEST_NZBGET_URL"),
        username: env("KROMA_TEST_NZBGET_USER"),
        password: password.into(),
        ..Client::default()
    })
}

fn add(client: &NzbGet, nzb: &str, name: &str) -> String {
    let url = format!("{}/{nzb}", env("KROMA_TEST_NZB_BASE"));
    client
        .add(&AddArgs {
            protocol: PROTOCOL.to_owned(),
            magnet_or_url: url,
            name: name.to_owned(),
            ..AddArgs::default()
        })
        .unwrap()
}

fn remove(client: &NzbGet, id: &str) {
    let removal = Removal {
        client_ref: id.to_owned(),
        delete_data: true,
    };
    client.remove(&removal).unwrap();
}

fn settled(client: &NzbGet, id: &str) -> (Status, Vec<State>) {
    let deadline = Instant::now() + Duration::from_secs(120);
    let mut seen: Vec<State> = Vec::new();
    loop {
        if let Some(job) = client.status(id).unwrap() {
            if seen.last() != Some(&job.state) {
                seen.push(job.state);
            }
            if matches!(job.state, State::Completed | State::Failed) {
                return (job, seen);
            }
        }
        assert!(Instant::now() < deadline, "still {seen:?} after two minutes");
        std::thread::sleep(Duration::from_millis(200));
    }
}

#[test]
#[ignore = "needs a running NZBGet with a news server"]
fn a_real_nzbget_downloads_an_nzb_through_to_completed_and_forgets_it_once_removed() {
    let client = nzbget(&env("KROMA_TEST_NZBGET_PASSWORD"));

    let version = client.test().unwrap();
    let id = add(&client, "good.nzb", "Kroma.Test.2026.1080p.WEB-DL.x264-GRP");
    let (job, seen) = settled(&client, &id);
    remove(&client, &id);

    assert!(version.starts_with("NZBGet "), "{version}");
    assert_eq!(job.state, State::Completed, "{seen:?} {:?}", job.error);
    assert_eq!(job.progress, 1.0);
    assert!(job.save_path.as_deref().is_some_and(|p| p.contains("Kroma.Test")), "{job:?}");
    assert!(client.status(&id).unwrap().is_none());
}

#[test]
#[ignore = "needs a running NZBGet with a news server"]
fn a_real_nzbget_downloads_a_release_again_when_it_is_added_again() {
    let client = nzbget(&env("KROMA_TEST_NZBGET_PASSWORD"));
    let name = "Kroma.Again.2026.1080p.WEB-DL.x264-GRP";

    let first = add(&client, "good.nzb", name);
    let (once, _) = settled(&client, &first);
    let second = add(&client, "good.nzb", name);
    let (again, seen) = settled(&client, &second);
    remove(&client, &first);
    remove(&client, &second);

    assert_eq!(once.state, State::Completed);
    assert_eq!(again.state, State::Completed, "{seen:?} {:?}", again.error);
}

#[test]
#[ignore = "needs a running NZBGet with a news server"]
fn a_real_nzbget_fails_an_nzb_whose_articles_the_server_does_not_have() {
    let client = nzbget(&env("KROMA_TEST_NZBGET_PASSWORD"));

    let id = add(&client, "missing.nzb", "Kroma.Missing.2026.1080p.WEB-DL.x264-GRP");
    let (job, seen) = settled(&client, &id);
    remove(&client, &id);

    assert_eq!(job.state, State::Failed, "{seen:?}");
    assert!(job.error.as_deref().is_some_and(|e| !e.is_empty()), "{job:?}");
}

#[test]
#[ignore = "needs a running NZBGet with a news server"]
fn a_real_nzbget_refuses_a_wrong_password_on_test() {
    let client = nzbget("not-the-password");

    let refused = client.test();

    assert!(refused.is_err(), "{refused:?}");
}
