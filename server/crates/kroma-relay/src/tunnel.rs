//! A connection from a server: let in, kept waiting, then joined to a visitor.

use std::io;
use std::sync::Arc;
use std::time::Duration;

use kroma_pass::Pass;
use kroma_tunnel::{Introduction, Knock, Refusal, ServerName};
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
    licence: Arc<Licence>,
    server: Arc<Server>,
    visitor: oneshot::Receiver<Box<Visitor>>,
}

impl Relay {
    pub(crate) async fn server(&self, mut stream: TcpStream, place: Place) -> io::Result<()> {
        let met = timeout(MANNERS, self.meet(&mut stream))
            .await
            .map_err(late)??;
        let Some((knock, mut line)) = met else {
            return Ok(());
        };
        drop(place);
        let Some(visitor) = self.visitor_for(&mut line, &stream).await else {
            return Ok(());
        };
        self.join((knock, line), stream, visitor).await
    }

    async fn meet(&self, stream: &mut TcpStream) -> io::Result<Option<(Knock, Line)>> {
        let mut knock = Knock::read(stream, (&self.name, &self.key)).await?;
        match self.let_in(stream, &mut knock).await {
            Ok(line) => Ok(Some((knock, line))),
            Err(Unfit::Lost(why)) => Err(why),
            Err(Unfit::Refused(refusal)) => {
                knock.refuse(stream, refusal).await?;
                Ok(None)
            }
        }
    }

    async fn let_in(&self, stream: &mut TcpStream, knock: &mut Knock) -> Result<Line, Unfit> {
        let pass = Pass::open(&knock.pass, &self.issuers, now()).map_err(|_| Refusal::Pass)?;
        let (challenge, signature) = knock.proof(stream).await?;
        pass.answers(&self.name, &challenge, &signature)
            .map_err(|_| Refusal::Key)?;
        let licence = self.licences.of(&pass);
        if licence.is_blocked() {
            return Err(Refusal::Blocked.into());
        }
        let own = ServerName::of(&pass.srv).host(&self.zone);
        let server = self.roll.enter(own, (&pass.hosts, pass.iat));
        let visitor = server.wait()?;
        knock.welcome(stream).await?;
        Ok(Line {
            pass,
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
        (mut knock, line): (Knock, Line),
        mut stream: TcpStream,
        visitor: Box<Visitor>,
    ) -> io::Result<()> {
        let introduction = Introduction {
            from: visitor.from,
            first: visitor.first.clone(),
        };
        let said = knock.introduce(&mut stream, (&introduction, &self.key));
        if !matches!(timeout(MANNERS, said).await, Ok(Ok(()))) {
            let _ = line.server.hand(visitor).await;
            return Ok(());
        }
        drop(knock);
        line.licence.carried(visitor.first.len());
        tokio::select! {
            carried = carry((&visitor.stream, FIRST_EXCHANGE), &stream, &line.licence) => carried,
            () = line.licence.blocked() => Ok(()),
            () = visitor.given_away() => Ok(()),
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

#[cfg(test)]
mod tests;
