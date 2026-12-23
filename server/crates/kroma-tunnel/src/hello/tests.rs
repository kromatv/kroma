use kroma_pass::Purpose;
use tokio::io::{duplex, DuplexStream};

use super::*;

const NAME: &str = "eu1.example.net";
const PASS: &str = "a pass";

fn identity() -> Identity {
    Identity::from_seed(&[3; 32]).unwrap()
}

fn key() -> Identity {
    Identity::from_seed(&[4; 32]).unwrap()
}

fn relay(sealed: bool) -> Relay {
    Relay {
        name: NAME.into(),
        address: String::new(),
        key: key().public(),
        sealed,
    }
}

fn visitor() -> Introduction {
    Introduction {
        from: "81.2.69.160:51000".parse().unwrap(),
        first: b"\x16\x03\x01max.example.net"[..].into(),
    }
}

async fn asks(stream: &mut DuplexStream, relay: &Relay) -> Result<Met, Unmet> {
    meet(stream, relay, (&identity(), PASS)).await
}

async fn knocks(stream: &mut DuplexStream) -> Knock {
    Knock::read(stream, (NAME, &key())).await.unwrap()
}

/// All that is said until the relay has brought a visitor, one end at a time.
async fn overheard(sealed: bool) -> Vec<u8> {
    let (mut server, mut to_server) = duplex(8192);
    let (mut to_relay, mut relay_end) = duplex(8192);
    let relay = relay(sealed);
    let listening = async {
        let mut heard = Vec::new();
        let (mut up, mut down) = ([0; 8192], [0; 8192]);
        loop {
            tokio::select! {
                Ok(read @ 1..) = to_server.read(&mut up) => {
                    heard.extend(&up[..read]);
                    to_relay.write_all(&up[..read]).await.unwrap();
                }
                Ok(read @ 1..) = to_relay.read(&mut down) => {
                    heard.extend(&down[..read]);
                    to_server.write_all(&down[..read]).await.unwrap();
                }
                else => return heard,
            }
        }
    };
    let relaying = async move {
        let mut knock = knocks(&mut relay_end).await;
        knock.proof(&mut relay_end).await.unwrap();
        knock.welcome(&mut relay_end).await.unwrap();
        let brought = (&visitor(), &key());
        knock.introduce(&mut relay_end, brought).await.unwrap();
    };
    let serving = async move {
        let met = asks(&mut server, &relay).await.unwrap();
        let came = met.visitor(&mut server, &relay.key).await.unwrap();
        assert_eq!(came, visitor());
    };
    tokio::join!(listening, relaying, serving).0
}

fn holds(heard: &[u8], said: &str) -> bool {
    heard
        .windows(said.len())
        .any(|part| part == said.as_bytes())
}

#[tokio::test]
async fn a_server_shows_its_pass_and_signs_the_challenge_for_this_relay() {
    for sealed in [false, true] {
        let (mut server, mut stream) = duplex(4096);
        let relay = relay(sealed);

        let met = async {
            let mut knock = knocks(&mut stream).await;
            let proof = knock.proof(&mut stream).await.unwrap();
            knock.welcome(&mut stream).await.unwrap();
            (knock, proof)
        };
        let (met, (knock, (challenge, signature))) = tokio::join!(asks(&mut server, &relay), met);

        assert_eq!(knock.pass, PASS);
        assert_eq!(knock.nonce, met.ok().unwrap().nonce);
        let parts: [&[u8]; 2] = [NAME.as_bytes(), &challenge];
        let answered = identity()
            .public()
            .verify(Purpose::Relay, &parts, &signature);
        assert!(answered.is_ok(), "sealed: {sealed}");
    }
}

#[tokio::test]
async fn every_refusal_reaches_the_server_as_it_was_given() {
    for sealed in [false, true] {
        for refusal in [Refusal::Pass, Refusal::Key, Refusal::Blocked, Refusal::Full] {
            let (mut server, mut stream) = duplex(4096);
            let relay = relay(sealed);

            let refusing = async {
                let mut knock = knocks(&mut stream).await;
                knock.refuse(&mut stream, refusal).await.unwrap();
            };
            let (met, ()) = tokio::join!(asks(&mut server, &relay), refusing);

            assert!(matches!(met, Err(Unmet::Refused(told)) if told == refusal));
        }
    }
}

#[tokio::test]
async fn an_answer_nobody_knows_and_a_relay_that_hangs_up_are_told_apart_from_a_refusal() {
    let (mut server, mut stream) = duplex(4096);
    stream.write_all(&[99]).await.unwrap();
    let unknown = asks(&mut server, &relay(false)).await;
    drop(stream);
    let gone = asks(&mut server, &relay(false)).await;

    assert!(matches!(unknown, Err(Unmet::Lost(_))));
    assert!(matches!(gone, Err(Unmet::Lost(_))));
}

#[tokio::test]
async fn a_relay_that_seals_nothing_at_all_has_not_said_welcome() {
    let (mut server, mut stream) = duplex(4096);
    let relay = relay(true);

    let saying_nothing = async {
        let mut knock = knocks(&mut stream).await;
        knock.say(&mut stream, b"").await.unwrap();
    };
    let (met, ()) = tokio::join!(asks(&mut server, &relay), saying_nothing);

    assert!(matches!(met, Err(Unmet::Lost(_))));
}

#[tokio::test]
async fn a_stranger_and_a_pass_too_long_are_turned_away() {
    let long = [
        &GREETING[..],
        &[0; 32],
        &sized(&[b'a'; LONGEST_PASS + 1]).unwrap(),
    ]
    .concat();

    for said in [vec![b'K'; 64], long] {
        let (mut stranger, mut stream) = duplex(4096);
        stranger.write_all(&said).await.unwrap();
        assert!(Knock::read(&mut stream, (NAME, &key())).await.is_err());
    }
}

#[tokio::test]
async fn somebody_on_the_way_reads_who_it_is_for_in_the_open_and_nothing_once_it_is_sealed() {
    let (open, sealed) = (overheard(false).await, overheard(true).await);

    for said in [PASS, "81.2.69.160", "max.example.net"] {
        assert!(holds(&open, said), "{said}");
        assert!(!holds(&sealed, said), "{said}");
    }
}

#[tokio::test]
async fn somebody_in_the_relays_place_is_shown_no_pass() {
    let (mut server, mut stream) = duplex(8192);
    let stranger = Identity::from_seed(&[5; 32]).unwrap();

    let posing = async move { Knock::read(&mut stream, (NAME, &stranger)).await.is_err() };
    let relay = relay(true);
    let shown = async move { asks(&mut server, &relay).await.err() };
    let (saw_nothing, unmet) = tokio::join!(posing, shown);

    assert!(saw_nothing);
    let why = unmet.unwrap().to_string();
    assert_eq!(why, "this is not the relay it should be");
}

#[tokio::test]
async fn a_relay_that_does_not_seal_is_never_spoken_to_in_the_open_instead() {
    let (mut server, mut stream) = duplex(8192);

    let older = async move {
        let mut greeting = [0; GREETING.len()];
        stream.read_exact(&mut greeting).await.unwrap();
        greeting
    };
    let relay = relay(true);
    let (met, greeting) = tokio::join!(asks(&mut server, &relay), older);

    assert_eq!(greeting, seal::GREETING);
    assert!(matches!(met, Err(Unmet::Lost(_))));
}
