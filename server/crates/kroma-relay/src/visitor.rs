use std::io;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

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
        let host = host.unwrap_or_default().to_ascii_lowercase();
        let host = host.trim_end_matches('.');
        let visitor = Box::new(Visitor {
            stream,
            from,
            first,
            _place: place,
            room: None,
        });
        if let Some(beside) = self.beside.iter().find(|beside| beside.is_called(host)) {
            return beside.receive(&visitor).await;
        }
        let Some(server) = self.called(host).await else {
            return turn_away(visitor.stream).await;
        };
        match server.hand(visitor).await {
            Ok(()) => Ok(()),
            Err(visitor) => turn_away(visitor.stream).await,
        }
    }

    async fn called(&self, host: &str) -> Option<Arc<Server>> {
        if self.opened.elapsed() < SETTLING {
            return self.roll.awaited(host).await;
        }
        self.roll.find(host)
    }
}

async fn turn_away(mut stream: TcpStream) -> io::Result<()> {
    stream.write_all(&NOBODY_BY_THAT_NAME).await?;
    stream.shutdown().await
}

#[cfg(test)]
mod tests {
    use kroma_pass::Identity;
    use tokio::time::Instant;

    use super::*;
    use crate::Config;

    fn key() -> Identity {
        Identity::from_seed(&[1; 32]).unwrap()
    }

    #[tokio::test(start_paused = true)]
    async fn a_server_that_is_not_here_is_waited_for_while_the_relay_is_new() {
        let relay = Relay::new(&Config::of_a_test(), key());
        let looked_for = || async {
            let started = Instant::now();
            assert!(relay.called("max.example.net").await.is_none());
            started.elapsed()
        };

        tokio::time::advance(SETTLING - Duration::from_millis(1)).await;
        assert!(looked_for().await > Duration::ZERO);
        assert_eq!(looked_for().await, Duration::ZERO);
    }
}
