//! A connection from a server: let in, kept waiting, then joined to a visitor.

use std::io;
use std::sync::Arc;
use std::time::Duration;

use kroma_pass::Pass;
use kroma_tunnel::{Introduction, Knock, Nonce, Refusal, ServerName};
use tokio::net::TcpStream;
use tokio::sync::oneshot;
use tokio::time::{sleep, timeout};

use crate::carry::carry;
use crate::crowd::Place;
use crate::door::{late, Relay, FIRST_EXCHANGE, MANNERS};
use crate::licence::Licence;
use crate::now;
use crate::roll::{Server, Visitor};

enum Unfit {
    Refused(Refusal),
    Lost(io::Error),
}

impl From<io::Error> for Unfit {
    fn from(why: io::Error) -> Self {
        Self::Lost(why)
    }
}

impl From<Refusal> for Unfit {
    fn from(refusal: Refusal) -> Self {
        Self::Refused(refusal)
    }
}

struct Line {
    pass: Pass,
    nonce: Nonce,
    licence: Arc<Licence>,
    server: Arc<Server>,
    visitor: oneshot::Receiver<Box<Visitor>>,
}

impl Relay {
    pub(crate) async fn server(&self, mut stream: TcpStream, place: Place) -> io::Result<()> {
        let let_in = timeout(MANNERS, self.let_in(&mut stream))
            .await
            .map_err(late)?;
        let mut line = match let_in {
            Ok(line) => line,
            Err(Unfit::Lost(why)) => return Err(why),
            Err(Unfit::Refused(refusal)) => return Knock::refuse(&mut stream, refusal).await,
        };
        drop(place);
        let Some(visitor) = self.visitor_for(&mut line, &stream).await else {
            return Ok(());
        };
        self.join(line, stream, visitor).await
    }

    async fn let_in(&self, stream: &mut TcpStream) -> Result<Line, Unfit> {
        let knock = Knock::read(stream).await?;
        let pass = Pass::open(&knock.pass, &self.issuers, now()).map_err(|_| Refusal::Pass)?;
        let (challenge, signature) = Knock::challenge(stream).await?;
        pass.answers(&self.name, &challenge, &signature)
            .map_err(|_| Refusal::Key)?;
        let licence = self.licences.of(&pass);
        if licence.is_blocked() {
            return Err(Refusal::Blocked.into());
        }
        let own = ServerName::of(&pass.srv).host(&self.zone);
        let server = self.roll.enter(own, (&pass.hosts, pass.iat));
        let visitor = server.wait()?;
        Knock::welcome(stream).await?;
        Ok(Line {
            pass,
            nonce: knock.nonce,
            licence,
            server,
            visitor,
        })
    }

    async fn visitor_for(&self, line: &mut Line, stream: &TcpStream) -> Option<Box<Visitor>> {
        let left = Duration::from_secs(line.pass.exp.saturating_sub(now()));
        tokio::select! {
            visitor = &mut line.visitor => return visitor.ok(),
            () = spoke(stream) => {}
            () = sleep(left) => {}
            () = line.licence.blocked() => {}
            () = self.leaving.cancelled() => {}
        }
        line.visitor.close();
        if let Ok(visitor) = line.visitor.try_recv() {
            let _ = line.server.hand(visitor).await;
        }
        None
    }

    async fn join(
        &self,
        line: Line,
        mut stream: TcpStream,
        visitor: Box<Visitor>,
    ) -> io::Result<()> {
        let introduction = Introduction {
            from: visitor.from,
            first: visitor.first.clone(),
        };
        let said = introduction.send(&mut stream, &self.key, &line.nonce);
        if !matches!(timeout(MANNERS, said).await, Ok(Ok(()))) {
            let _ = line.server.hand(visitor).await;
            return Ok(());
        }
        line.licence.carried(visitor.first.len());
        tokio::select! {
            carried = carry(&visitor.stream, &stream, &line.licence) => carried,
            () = line.licence.blocked() => Ok(()),
            () = stalled(&visitor.stream, FIRST_EXCHANGE) => Ok(()),
        }
    }
}

async fn stalled(visitor: &TcpStream, grace: Duration) {
    if timeout(grace, visitor.peek(&mut [0])).await.is_ok() {
        std::future::pending().await
    }
}

async fn spoke(stream: &TcpStream) {
    loop {
        let ready = stream.readable().await;
        let quiet = || {
            stream
                .try_read(&mut [0])
                .is_err_and(|why| why.kind() == io::ErrorKind::WouldBlock)
        };
        if ready.is_err() || !quiet() {
            return;
        }
    }
}

#[cfg(test)]
#[allow(clippy::disallowed_methods, reason = "connects to a listener of its own")]
mod tests {
    use tokio::io::AsyncWriteExt;
    use tokio::net::{TcpListener, TcpStream};
    use tokio::time::{timeout, Duration};

    use super::stalled;

    const BLINK: Duration = Duration::from_millis(50);
    const LONG: Duration = Duration::from_secs(30);

    async fn two_ends() -> (TcpStream, TcpStream) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let at = listener.local_addr().unwrap();
        let caller = TcpStream::connect(at).await.unwrap();
        (caller, listener.accept().await.unwrap().0)
    }

    #[tokio::test]
    async fn a_visitor_that_says_nothing_is_let_go() {
        let (_caller, visitor) = two_ends().await;

        let let_go = timeout(LONG, stalled(&visitor, BLINK)).await;

        assert!(let_go.is_ok());
    }

    #[tokio::test]
    async fn a_visitor_that_speaks_is_left_alone() {
        let (mut caller, visitor) = two_ends().await;
        caller.write_all(b"hi").await.unwrap();
        caller.flush().await.unwrap();

        assert!(timeout(BLINK, stalled(&visitor, LONG)).await.is_err());
    }
}
