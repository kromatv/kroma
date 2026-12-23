use std::io;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use kroma_tunnel::ServerName;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::crowd::Place;
use crate::door::{late, Relay, MANNERS};
use crate::roll::{Server, Visitor};
use crate::sni::Opening;

const NOBODY_BY_THAT_NAME: [u8; 7] = [21, 3, 3, 0, 2, 2, 112];
const SETTLING: Duration = Duration::from_secs(10);

impl Relay {
    pub(crate) async fn visitor(
        &self,
        mut stream: TcpStream,
        (from, place): (SocketAddr, Place),
    ) -> io::Result<()> {
        let Opening { host, first } = timeout(MANNERS, Opening::read(&mut stream))
            .await
            .map_err(late)??;
        let host = host.unwrap_or_default();
        let visitor = Box::new(Visitor {
            stream,
            from,
            first,
            _place: place,
            room: None,
        });
        if let Some(beside) = self.beside.iter().find(|beside| beside.is_called(&host)) {
            return beside.receive(&visitor).await;
        }
        let name = ServerName::in_host(&host, &self.zone);
        let Some(server) = name.and_then(|name| self.called(name)) else {
            return turn_away(visitor.stream).await;
        };
        match server.hand(visitor).await {
            Ok(()) => Ok(()),
            Err(visitor) => turn_away(visitor.stream).await,
        }
    }

    fn called(&self, name: ServerName) -> Option<Arc<Server>> {
        if self.opened.elapsed() < SETTLING {
            return Some(self.roll.enter(name));
        }
        self.roll.find(&name)
    }
}

async fn turn_away(mut stream: TcpStream) -> io::Result<()> {
    stream.write_all(&NOBODY_BY_THAT_NAME).await?;
    stream.shutdown().await
}

#[cfg(test)]
mod tests {
    use kroma_pass::Identity;

    use super::*;
    use crate::Config;

    fn key(seed: u8) -> Identity {
        Identity::from_seed(&[seed; 32]).unwrap()
    }

    #[tokio::test(start_paused = true)]
    async fn a_server_that_is_not_here_is_waited_for_while_the_relay_is_new() {
        let relay = Relay::new(&Config::of_a_test(), key(1));
        let name = || ServerName::of(&key(2).public());
        let awaited = |relay: &Relay| relay.called(name()).is_some();

        tokio::time::advance(SETTLING - Duration::from_millis(1)).await;
        assert!(awaited(&relay));

        tokio::time::advance(Duration::from_millis(1)).await;
        assert!(!awaited(&relay));
    }
}
