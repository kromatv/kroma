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
            carried = carry((&visitor.stream, FIRST_EXCHANGE), &stream, &line.licence) => carried,
            () = line.licence.blocked() => Ok(()),
        }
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
