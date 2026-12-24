#![allow(
    clippy::disallowed_methods,
    reason = "connects to a relay on this machine"
)]

use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::task::AbortHandle;

use super::*;
use crate::Knock;

const NAME: &str = "eu1.example.net";
const SOON: Duration = Duration::from_secs(5);

struct Straight;

impl Dial for Straight {
    async fn dial(&self, address: &str) -> io::Result<TcpStream> {
        TcpStream::connect(address).await
    }
}

struct Fixture {
    relay: TcpListener,
    key: Identity,
    pass: watch::Sender<String>,
    visits: mpsc::Receiver<Visit>,
    standing: watch::Receiver<Standing>,
    running: AbortHandle,
}

impl Drop for Fixture {
    fn drop(&mut self) {
        self.running.abort();
    }
}

async fn fixture(pass: &str) -> Fixture {
    let relay = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let key = Identity::from_seed(&[4; 32]).unwrap();
    let (shown, shown_there) = watch::channel(pass.to_owned());
    let (came, visits) = mpsc::channel(1);
    let (stands, standing) = watch::channel(Standing::Off);
    let connector = Connector {
        dial: Straight,
        relay: Relay {
            name: NAME.into(),
            address: relay.local_addr().unwrap().to_string(),
            key: key.public(),
            sealed: true,
        },
        identity: Arc::new(Identity::from_seed(&[3; 32]).unwrap()),
        pass: shown_there,
        visits: came,
        standing: stands,
    };
    Fixture {
        relay,
        key,
        pass: shown,
        visits,
        standing,
        running: tokio::spawn(connector.run()).abort_handle(),
    }
}

impl Fixture {
    async fn knock(&self) -> (TcpStream, Knock) {
        let (mut stream, _) = timeout(SOON, self.relay.accept()).await.unwrap().unwrap();
        let knock = Knock::read(&mut stream, (NAME, &self.key)).await.unwrap();
        (stream, knock)
    }

    async fn welcomed(&self) -> (TcpStream, Knock) {
        let (mut stream, mut knock) = self.knock().await;
        knock.proof(&mut stream).await.unwrap();
        knock.welcome(&mut stream).await.unwrap();
        (stream, knock)
    }

    async fn stands(&mut self, standing: Standing) {
        let there = self.standing.wait_for(|now| *now == standing);
        timeout(SOON, there).await.unwrap().unwrap();
    }

    async fn dials(&self) -> bool {
        let dialled = timeout(Duration::from_millis(200), self.relay.accept());
        dialled.await.is_ok()
    }
}

fn visitor() -> Introduction {
    Introduction {
        from: "81.2.69.160:51000".parse().unwrap(),
        first: b"hello"[..].into(),
    }
}

#[tokio::test]
async fn connections_wait_ahead_and_a_visitor_comes_through_one() {
    let mut f = fixture("a pass").await;
    let mut lines = Vec::new();
    for _ in 0..AHEAD {
        lines.push(f.welcomed().await);
    }
    assert!(!f.dials().await);

    let (stream, knock) = &mut lines[3];
    knock.introduce(stream, (&visitor(), &f.key)).await.unwrap();
    let mut visit = timeout(SOON, f.visits.recv()).await.unwrap().unwrap();
    let mut first = [0; 5];
    visit.read_exact(&mut first).await.unwrap();
    visit.write_all(b"welcome").await.unwrap();
    let mut back = [0; 7];
    stream.read_exact(&mut back).await.unwrap();

    assert_eq!(knock.pass, "a pass");
    assert_eq!((&first, &back), (b"hello", b"welcome"));
    assert_eq!(visit.from(), visitor().from);
    assert!(f.dials().await, "another connection takes its place");
}

#[tokio::test]
async fn a_visitor_the_relay_did_not_sign_for_is_dropped_and_the_line_dialled_again() {
    let mut f = fixture("a pass").await;
    let (mut stream, mut knock) = f.welcomed().await;
    let stranger = Identity::from_seed(&[9; 32]).unwrap();

    knock
        .introduce(&mut stream, (&visitor(), &stranger))
        .await
        .unwrap();

    assert_eq!(stream.read(&mut [0; 1]).await.unwrap(), 0);
    assert!(f.visits.try_recv().is_err());
    let why = "the relay did not sign this visitor".into();
    f.stands(Standing::Unreachable(why)).await;
}

#[tokio::test]
async fn it_is_dialling_until_the_relay_has_answered() {
    let mut f = fixture("a pass").await;

    f.stands(Standing::Dialling).await;
    f.welcomed().await;
    f.stands(Standing::Open).await;
}

#[tokio::test]
async fn nothing_is_dialled_without_a_pass_and_everything_closes_when_it_goes() {
    let mut f = fixture("").await;
    assert!(!f.dials().await);
    assert_eq!(*f.standing.borrow(), Standing::Off);

    f.pass.send_replace("a pass".into());
    let (mut stream, _) = f.welcomed().await;
    f.stands(Standing::Open).await;
    f.pass.send_replace(String::new());

    f.stands(Standing::Off).await;
    let closed = timeout(SOON, stream.read(&mut [0; 1])).await.unwrap();
    assert!(matches!(closed, Ok(0) | Err(_)));
}

#[tokio::test]
async fn a_refusal_is_told_and_a_new_pass_is_shown_at_once() {
    let mut f = fixture("an old pass").await;
    for _ in 0..AHEAD {
        let (mut stream, mut knock) = f.knock().await;
        knock.refuse(&mut stream, Refusal::Pass).await.unwrap();
    }
    f.stands(Standing::Refused(Refusal::Pass)).await;
    assert!(!f.dials().await);

    f.pass.send_replace("a new pass".into());
    let (_, knock) = f.knock().await;

    assert_eq!(knock.pass, "a new pass");
}

#[tokio::test]
async fn a_relay_that_hangs_up_is_dialled_again() {
    let mut f = fixture("a pass").await;
    for _ in 0..AHEAD {
        drop(f.relay.accept().await.unwrap());
    }

    let unreachable = f
        .standing
        .wait_for(|now| matches!(now, Standing::Unreachable(_)));
    timeout(SOON, unreachable).await.unwrap().unwrap();
    let (stream, _) = f.welcomed().await;
    f.stands(Standing::Open).await;
    drop(stream);
    f.welcomed().await;
}

#[tokio::test]
async fn it_stops_once_nobody_takes_the_visitors() {
    let mut f = fixture("a pass").await;
    let (mut stream, mut knock) = f.welcomed().await;
    f.visits.close();

    knock
        .introduce(&mut stream, (&visitor(), &f.key))
        .await
        .unwrap();

    timeout(SOON, async {
        while !f.running.is_finished() {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
    })
    .await
    .unwrap();
}
