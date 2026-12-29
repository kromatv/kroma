use std::sync::Mutex;

use tokio::io::{AsyncReadExt, AsyncWriteExt};

use super::*;
use crate::Upstream;

const CALLER: &str = "tv.kroma.test";
const CREDENTIAL: &str = "secret";

struct TestPolicy {
    verdict: Verdict,
    flows: Mutex<Vec<Flow>>,
    asked: Mutex<Vec<Request>>,
}

impl TestPolicy {
    fn answering(verdict: Verdict) -> Arc<Self> {
        Arc::new(Self {
            verdict,
            flows: Mutex::new(Vec::new()),
            asked: Mutex::new(Vec::new()),
        })
    }

    fn allowing_private() -> Arc<Self> {
        Self::answering(Verdict::Direct(Reach {
            private_allowed: true,
            ..Reach::default()
        }))
    }

    async fn flow(&self) -> Flow {
        for _ in 0..100 {
            if let Some(flow) = self.flows.lock().unwrap().first().cloned() {
                return flow;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
        panic!("no flow was recorded");
    }
}

impl Policy for TestPolicy {
    fn caller_of(&self, credential: &str) -> Option<String> {
        (credential == CREDENTIAL).then(|| CALLER.to_string())
    }

    fn decide(&self, request: &Request) -> Ruling {
        self.asked.lock().unwrap().push(request.clone());
        self.verdict.clone().into()
    }

    fn record(&self, flow: Flow) {
        self.flows.lock().unwrap().push(flow);
    }
}

struct Failing;

impl Policy for Failing {
    fn caller_of(&self, _credential: &str) -> Option<String> {
        None
    }

    fn decide(&self, _request: &Request) -> Ruling {
        panic!("the rules are gone")
    }

    fn record(&self, _flow: Flow) {}
}

fn a_request() -> Request {
    Request {
        caller: CALLER.into(),
        purpose: "peers".into(),
        host: Host::Name("tracker.example.org".into()),
        port: 443,
    }
}

async fn echo_server() -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        while let Ok((mut stream, _)) = listener.accept().await {
            tokio::spawn(async move {
                let (mut read, mut write) = stream.split();
                let _ = tokio::io::copy(&mut read, &mut write).await;
            });
        }
    });
    addr
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own client of the gateway it serves on loopback"
)]
async fn dial(gateway: SocketAddr) -> TcpStream {
    TcpStream::connect(gateway).await.unwrap()
}

async fn serving(policy: Arc<TestPolicy>) -> SocketAddr {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let gateway = listener.local_addr().unwrap();
    tokio::spawn(serve_tcp(listener, policy));
    gateway
}

fn connect_request(host: &str, port: u16) -> Vec<u8> {
    let mut request = vec![0x05, 0x01, 0x00];
    match host.parse::<IpAddr>() {
        Ok(IpAddr::V4(v4)) => {
            request.push(0x01);
            request.extend_from_slice(&v4.octets());
        }
        Ok(IpAddr::V6(v6)) => {
            request.push(0x04);
            request.extend_from_slice(&v6.octets());
        }
        Err(_) => {
            request.push(0x03);
            request.push(host.len() as u8);
            request.extend_from_slice(host.as_bytes());
        }
    }
    request.extend_from_slice(&port.to_be_bytes());
    request
}

async fn socks_connect(
    gateway: SocketAddr,
    password: &str,
    host: &str,
    port: u16,
) -> (TcpStream, u8) {
    let mut stream = dial(gateway).await;
    stream.write_all(&[0x05, 0x01, 0x02]).await.unwrap();
    let mut chosen = [0u8; 2];
    stream.read_exact(&mut chosen).await.unwrap();
    assert_eq!(chosen, [0x05, 0x02]);
    let mut auth = vec![0x01, 5];
    auth.extend_from_slice(b"peers");
    auth.push(password.len() as u8);
    auth.extend_from_slice(password.as_bytes());
    stream.write_all(&auth).await.unwrap();
    let mut status = [0u8; 2];
    stream.read_exact(&mut status).await.unwrap();
    if status[1] != 0 {
        return (stream, 0xff);
    }
    stream
        .write_all(&connect_request(host, port))
        .await
        .unwrap();
    let mut answer = [0u8; 10];
    stream.read_exact(&mut answer).await.unwrap();
    (stream, answer[1])
}

#[tokio::test]
async fn an_allowed_connection_is_relayed_and_reported_with_its_bytes() {
    let echo = echo_server().await;
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (mut stream, answer) = socks_connect(gateway, CREDENTIAL, "127.0.0.1", echo.port()).await;
    stream.write_all(b"ping").await.unwrap();
    let mut back = [0u8; 4];
    stream.read_exact(&mut back).await.unwrap();
    drop(stream);

    assert_eq!(answer, 0x00);
    assert_eq!(&back, b"ping");
    let flow = policy.flow().await;
    assert_eq!(flow.caller, CALLER);
    assert_eq!(flow.purpose, "peers");
    assert_eq!(flow.route, Route::Direct);
    assert_eq!((flow.bytes_up, flow.bytes_down), (4, 4));
    assert_eq!(flow.error, None);
}

#[tokio::test]
async fn a_caller_offering_no_credentials_is_refused_before_naming_a_destination() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;
    let mut stream = dial(gateway).await;

    stream.write_all(&[0x05, 0x01, 0x00]).await.unwrap();
    let mut chosen = [0u8; 2];
    stream.read_exact(&mut chosen).await.unwrap();

    assert_eq!(chosen, [0x05, 0xff]);
    assert!(policy.asked.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_credential_the_policy_does_not_know_is_refused() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, "guessed", "127.0.0.1", 9).await;

    assert_eq!(answer, 0xff);
    assert!(policy.asked.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_blocked_connection_is_refused_and_still_reported() {
    let policy = TestPolicy::answering(Verdict::Block("not on the list".into()));
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "tracker.example.org", 443).await;

    assert_eq!(answer, 0x02);
    let flow = policy.flow().await;
    assert_eq!(flow.route, Route::Blocked);
    assert_eq!(flow.host, "tracker.example.org");
    assert_eq!(flow.error.as_deref(), Some("not on the list"));
    assert_eq!((flow.bytes_up, flow.bytes_down), (0, 0));
}

#[tokio::test]
async fn a_name_that_resolves_to_this_machine_is_refused_unless_private_is_allowed() {
    let echo = echo_server().await;
    let policy = TestPolicy::answering(Verdict::Direct(Reach {
        private_allowed: false,
        ..Reach::default()
    }));
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "localhost", echo.port()).await;

    assert_eq!(answer, 0x02);
    let flow = policy.flow().await;
    assert_eq!(flow.route, Route::Blocked);
    assert!(flow.error.unwrap().contains("may not reach"));
}

#[tokio::test]
async fn link_local_stays_unreachable_even_when_private_is_allowed() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (_plain, plain) = socks_connect(gateway, CREDENTIAL, "169.254.169.254", 80).await;
    let (_mapped, mapped) = socks_connect(gateway, CREDENTIAL, "::ffff:169.254.169.254", 80).await;

    assert_eq!(plain, 0x02);
    assert_eq!(mapped, 0x02);
}

#[tokio::test]
async fn small_writes_leave_at_once_from_the_first_address_that_answers() {
    let nobody = "127.0.0.1:1".parse().unwrap();
    let host = Host::Name("a.test".into());

    let stream = connect_first(&host, vec![nobody, echo_server().await]).await.unwrap();

    assert!(stream.nodelay().unwrap());
}

#[tokio::test]
async fn a_destination_refusing_every_address_is_answered_connection_refused() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "127.0.0.1", 1).await;

    assert_eq!(answer, 0x05);
    let flow = policy.flow().await;
    assert_eq!(flow.route, Route::Direct);
    assert!(flow.error.unwrap().starts_with("connect 127.0.0.1:1"));
}

#[tokio::test]
async fn a_name_that_does_not_resolve_is_answered_host_unreachable() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "nowhere.invalid", 443).await;

    assert_eq!(answer, 0x04);
    assert!(policy
        .flow()
        .await
        .error
        .unwrap()
        .starts_with("resolve nowhere.invalid"));
}

#[tokio::test]
async fn anything_but_connect_is_refused() {
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;
    let mut stream = dial(gateway).await;
    stream.write_all(&[0x05, 0x01, 0x02]).await.unwrap();
    let mut chosen = [0u8; 2];
    stream.read_exact(&mut chosen).await.unwrap();
    let mut auth = vec![0x01, 3];
    auth.extend_from_slice(b"dht");
    auth.push(CREDENTIAL.len() as u8);
    auth.extend_from_slice(CREDENTIAL.as_bytes());
    stream.write_all(&auth).await.unwrap();
    let mut status = [0u8; 2];
    stream.read_exact(&mut status).await.unwrap();

    let mut associate = connect_request("0.0.0.0", 0);
    associate[1] = 0x03;
    stream.write_all(&associate).await.unwrap();
    let mut answer = [0u8; 10];
    stream.read_exact(&mut answer).await.unwrap();

    assert_eq!(answer[1], 0x07);
}

#[tokio::test]
async fn an_upstream_route_hands_the_name_itself_to_the_upstream_proxy() {
    let echo = echo_server().await;
    let upstream_policy = Arc::new(UpstreamPolicy::default());
    let upstream_listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let upstream_addr = upstream_listener.local_addr().unwrap();
    tokio::spawn(serve_tcp(upstream_listener, upstream_policy.clone()));
    let policy = TestPolicy::answering(Verdict::Upstream(Upstream {
        address: upstream_addr.to_string(),
        credentials: Some(("bridge".into(), "bridge-secret".into())),
    }));
    let gateway = serving(policy.clone()).await;

    let (mut stream, answer) = socks_connect(gateway, CREDENTIAL, "localhost", echo.port()).await;
    stream.write_all(b"through").await.unwrap();
    let mut back = [0u8; 7];
    stream.read_exact(&mut back).await.unwrap();
    drop(stream);

    assert_eq!(answer, 0x00);
    assert_eq!(&back, b"through");
    let seen = upstream_policy.asked.lock().unwrap().clone();
    assert_eq!(seen[0].host, Host::Name("localhost".into()));
    assert_eq!(seen[0].purpose, "bridge");
    assert_eq!(policy.flow().await.route, Route::Upstream);
}

#[tokio::test]
async fn an_upstream_proxy_that_is_not_there_is_answered_host_unreachable() {
    let policy = TestPolicy::answering(Verdict::Upstream(Upstream {
        address: "127.0.0.1:1".into(),
        credentials: None,
    }));
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "tracker.example.org", 443).await;

    assert_eq!(answer, 0x04);
    assert_eq!(policy.flow().await.route, Route::Upstream);
}

#[tokio::test(start_paused = true)]
async fn an_upstream_proxy_that_says_nothing_is_given_up_on() {
    let silent = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let proxy = Upstream {
        address: silent.local_addr().unwrap().to_string(),
        credentials: None,
    };

    let refused = dial_upstream(&proxy, &a_request()).await.err();

    assert_eq!(refused.unwrap().1, "the upstream proxy did not answer in time");
}

#[derive(Default)]
struct UpstreamPolicy {
    asked: Mutex<Vec<Request>>,
}

impl Policy for UpstreamPolicy {
    fn caller_of(&self, credential: &str) -> Option<String> {
        (credential == "bridge-secret").then(|| "kroma".to_string())
    }

    fn decide(&self, request: &Request) -> Ruling {
        self.asked.lock().unwrap().push(request.clone());
        Verdict::Direct(Reach {
            private_allowed: true,
            ..Reach::default()
        })
        .into()
    }

    fn record(&self, _flow: Flow) {}
}

#[tokio::test]
async fn a_name_that_resolves_to_loopback_is_refused_unless_it_is_localhost() {
    let echo = echo_server().await;
    let policy = TestPolicy::allowing_private();
    let gateway = serving(policy.clone()).await;

    let (_stream, answer) = socks_connect(gateway, CREDENTIAL, "127.1", echo.port()).await;

    assert_eq!(answer, 0x02);
    let flow = policy.flow().await;
    assert_eq!(flow.route, Route::Blocked);
    assert!(flow.error.unwrap().contains("may not reach"));
}

#[tokio::test]
async fn this_machine_on_one_of_its_own_ports_is_refused_even_where_private_is_allowed() {
    let echo = echo_server().await;
    let policy = TestPolicy::answering(Verdict::Direct(Reach {
        private_allowed: true,
        own_ports: vec![echo.port()],
    }));
    let gateway = serving(policy.clone()).await;

    let (_named, named) = socks_connect(gateway, CREDENTIAL, "localhost", echo.port()).await;
    let (_literal, literal) = socks_connect(gateway, CREDENTIAL, "127.0.0.1", echo.port()).await;

    assert_eq!((named, literal), (0x02, 0x02));
}

#[tokio::test]
async fn a_policy_that_fails_blocks_what_it_was_asked() {
    let ruling = decide(Arc::new(Failing), a_request()).await;

    assert!(matches!(ruling.verdict, Verdict::Block(reason) if reason == "the policy failed"));
}

#[tokio::test]
async fn a_caller_that_leaves_ends_the_relay_and_only_a_cut_copy_is_an_error() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let address = listener.local_addr().unwrap();
    let (mut gone, left) = tokio::io::duplex(10);
    drop(left);
    let (mut leaving, far) = tokio::io::duplex(10);

    let unanswered = relay(&mut gone, dial(address).await, Route::Direct).await;
    let _ = listener.accept().await.unwrap();
    let target = dial(address).await;
    let (mut peer, _) = listener.accept().await.unwrap();
    peer.write_all(b"late").await.unwrap();
    let (cut, ()) = tokio::join!(relay(&mut leaving, target, Route::Direct), async {
        drop(far);
    });

    assert_eq!(unanswered.error, None);
    assert!(cut.error.unwrap().contains("broken pipe"));
}

#[cfg(unix)]
#[tokio::test]
async fn a_listener_that_fails_ends_the_gateway() {
    let (broken, _) = std::os::unix::net::UnixStream::pair().unwrap();
    broken.set_nonblocking(true).unwrap();
    let broken = std::net::TcpListener::from(std::os::fd::OwnedFd::from(broken));

    let serving = serve_tcp(
        TcpListener::from_std(broken).unwrap(),
        TestPolicy::allowing_private(),
    );

    let ended = tokio::time::timeout(Duration::from_secs(5), serving).await;
    assert!(ended.is_ok());
}

fn landing<'a>(host: &'a Host, reach: &'a Reach) -> Landing<'a> {
    Landing {
        host,
        port: 4040,
        reach,
        networks: vec![lan::LocalNetwork {
            address: "192.168.1.2".parse().unwrap(),
            prefix: 24,
        }],
    }
}

fn admitted(host: &Host, reach: &Reach, ips: &[&str]) -> Vec<bool> {
    let landing = landing(host, reach);
    ips.iter()
        .map(|ip| landing.admits(ip.parse().unwrap()))
        .collect()
}

#[test]
fn a_cloud_metadata_service_is_never_admitted() {
    let reach = Reach {
        private_allowed: true,
        ..Reach::default()
    };
    let host = Host::Name("metadata.example".into());

    let answers = admitted(
        &host,
        &reach,
        &["100.100.100.200", "fd00:ec2::254", "::ffff:100.100.100.200"],
    );

    assert_eq!(answers, [false, false, false]);
}

#[test]
fn this_machine_s_own_address_is_refused_on_its_own_ports_and_admitted_on_others() {
    let host = Host::Name("nas.local".into());
    let guarded = Reach {
        private_allowed: true,
        own_ports: vec![4040],
    };
    let unguarded = Reach {
        private_allowed: true,
        own_ports: vec![8096],
    };

    let answers = (
        admitted(
            &host,
            &guarded,
            &["192.168.1.2", "192.168.1.255", "192.168.1.20"],
        ),
        admitted(&host, &unguarded, &["192.168.1.2"]),
    );

    assert_eq!(answers, (vec![false, false, true], vec![true]));
}

#[test]
fn loopback_is_admitted_for_localhost_and_a_literal_and_refused_for_any_other_name() {
    let reach = Reach {
        private_allowed: true,
        ..Reach::default()
    };
    let hosts = [
        Host::Name("LocalHost.".into()),
        Host::Name("kroma.localhost".into()),
        Host::Ip("127.0.0.1".parse().unwrap()),
        Host::Name("rebound.example".into()),
        Host::Name("localhost.example".into()),
    ];

    let answers: Vec<bool> = hosts
        .iter()
        .flat_map(|host| admitted(host, &reach, &["127.0.0.1"]))
        .collect();

    assert_eq!(answers, [true, true, true, false, false]);
}

#[test]
fn a_name_that_resolves_to_no_address_is_answered_host_unreachable() {
    let host = Host::Name("empty.example".into());
    let reach = Reach::default();

    let checked = landing(&host, &reach).check(&[]);

    assert_eq!(
        checked,
        Err((
            Reply::HostUnreachable,
            "empty.example resolved to no address".to_string()
        ))
    );
}
