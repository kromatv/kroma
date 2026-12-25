//! The program itself, from its environment to the signal that stops it.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use std::io::{BufRead, BufReader, Lines};
use std::net::SocketAddr;
use std::os::unix::fs::PermissionsExt;
use std::os::unix::net::UnixDatagram;
use std::path::Path;
use std::process::{Child, ChildStdout, Command, ExitStatus, Stdio};
use std::time::Duration;

use kroma_pass::Identity;
use rustix::process::{kill_process, Pid, Signal};
use serde_json::json;
use tokio::net::TcpStream;
use tokio::time::{sleep, timeout};
use world::{echoed, identity, issuer, listener, pass, server, NAME, SOON, ZONE};

const LISTENS: &str = "the relay listens on ";

struct Program {
    child: Child,
    _said: Lines<BufReader<ChildStdout>>,
}

impl Program {
    fn with(key_file: &Path) -> Command {
        let mut command = Command::new(env!("CARGO_BIN_EXE_kroma-relay"));
        command
            .env_remove("RUST_LOG")
            .env("NO_COLOR", "1")
            .env("KROMA_RELAY_LISTEN", "127.0.0.1:0")
            .env("KROMA_RELAY_NAME", NAME)
            .env("KROMA_RELAY_ZONE", ZONE)
            .env("KROMA_RELAY_ISSUERS", issuer().public().to_string())
            .env("KROMA_RELAY_REPORTS", "http://127.0.0.1:1/usage")
            .env("KROMA_RELAY_KEY_FILE", key_file)
            .stdout(Stdio::piped());
        command
    }

    fn started(command: &mut Command) -> (Self, SocketAddr) {
        let mut child = command.spawn().unwrap();
        let mut said = BufReader::new(child.stdout.take().unwrap()).lines();
        let at = said
            .by_ref()
            .map_while(Result::ok)
            .find_map(|line| {
                let (_, after) = line.split_once(LISTENS)?;
                after.split(' ').next()?.parse().ok()
            })
            .expect("the program says where it listens");
        (Self { child, _said: said }, at)
    }

    fn told_to_stop(&self) {
        kill_process(Pid::from_child(&self.child), Signal::TERM).unwrap();
    }

    async fn ended_soon(mut self) -> ExitStatus {
        let ended = async {
            loop {
                if let Some(status) = self.child.try_wait().unwrap() {
                    return status;
                }
                sleep(Duration::from_millis(20)).await;
            }
        };
        timeout(SOON, ended).await.expect("the program ends")
    }

    fn ended(mut self) -> ExitStatus {
        self.child.wait().unwrap()
    }
}

impl Drop for Program {
    fn drop(&mut self) {
        let _ = self.child.kill();
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn started_again_in_the_middle_of_a_film_it_soon_listens_where_it_did() {
    let folder = kroma_testing::temp_dir("relay");
    let key_file = folder.path().join("key");
    std::fs::write(&key_file, [2; 32]).unwrap();
    let (program, at) = Program::started(&mut Program::with(&key_file));
    let key = identity(3);
    let server = server(at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(at).await.unwrap();
    echoed(&mut session, b"a film").await;

    program.told_to_stop();
    let ended = program.ended_soon().await;
    let mut again = Program::with(&key_file);
    let (_program, back) = Program::started(again.env("KROMA_RELAY_LISTEN", at.to_string()));

    assert!(ended.success());
    assert_eq!(back, at);
    assert!(server.visited(at).await.is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn told_to_stop_beside_another_it_takes_nobody_new_and_lets_a_film_go_on() {
    let folder = kroma_testing::temp_dir("relay");
    let key_file = folder.path().join("key");
    std::fs::write(&key_file, [2; 32]).unwrap();
    let (program, at) = Program::started(&mut Program::with(&key_file));
    let key = identity(3);
    let server = server(at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(at).await.unwrap();
    echoed(&mut session, b"before").await;
    let next = listener(at);

    program.told_to_stop();
    sleep(Duration::from_secs(3)).await;
    drop(next);
    let refused = TcpStream::connect(at).await.is_err();
    let heard = echoed(&mut session, b"after").await;
    drop(session);

    assert!(refused, "it does not listen any more");
    assert_eq!(heard, b"after");
    assert!(program.ended_soon().await.success());
}

#[test]
fn its_key_is_made_once_and_is_its_own_to_read() {
    let folder = kroma_testing::temp_dir("relay-key");
    let key_file = folder.path().join("key");
    let start_and_stop = || {
        let (program, _) = Program::started(&mut Program::with(&key_file));
        program.told_to_stop();
        assert!(program.ended().success());
        std::fs::read(&key_file).unwrap()
    };

    let (first, again) = (start_and_stop(), start_and_stop());

    assert_eq!(first, again);
    assert!(Identity::from_seed(&first).is_ok());
    let mode = std::fs::metadata(&key_file).unwrap().permissions().mode();
    assert_eq!(mode & 0o777, 0o600);
}

#[test]
fn it_does_not_start_without_a_zone() {
    let folder = kroma_testing::temp_dir("relay-zone");

    let ended = Program::with(&folder.path().join("key"))
        .env_remove("KROMA_RELAY_ZONE")
        .stderr(Stdio::piped())
        .output()
        .unwrap();

    assert!(!ended.status.success());
    assert!(String::from_utf8_lossy(&ended.stderr).contains("KROMA_RELAY_ZONE is not set"));
}

#[test]
fn it_says_it_is_ready_once_it_can_be_connected_to() {
    let folder = kroma_testing::temp_dir("relay-ready");
    let notify = folder.path().join("notify");
    let systemd = UnixDatagram::bind(&notify).unwrap();
    systemd
        .set_read_timeout(Some(Duration::from_secs(10)))
        .unwrap();
    let mut command = Program::with(&folder.path().join("key"));

    let (_program, at) = Program::started(command.env("NOTIFY_SOCKET", &notify));
    let mut said = [0; 64];
    let length = systemd.recv(&mut said).unwrap();

    assert_eq!(&said[..length], b"READY=1");
    assert!(std::net::TcpStream::connect(at).is_ok());
}

#[test]
fn it_runs_though_nobody_hears_that_it_is_ready() {
    let folder = kroma_testing::temp_dir("relay-unheard");
    let mut command = Program::with(&folder.path().join("key"));

    let (program, at) = Program::started(command.env("NOTIFY_SOCKET", "/nowhere/notify"));
    let connected = std::net::TcpStream::connect(at).is_ok();
    program.told_to_stop();

    assert!(connected);
    assert!(program.ended().success());
}
