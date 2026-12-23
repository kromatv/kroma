use std::io;
use std::net::SocketAddr;

use kroma_tunnel::ServerName;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::crowd::Place;
use crate::door::{late, Relay, MANNERS};
use crate::roll::Visitor;
use crate::sni::Opening;

const NOBODY_BY_THAT_NAME: [u8; 7] = [21, 3, 3, 0, 2, 2, 112];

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
        });
        if let Some(beside) = self.beside.iter().find(|beside| beside.is_called(&host)) {
            return beside.receive(&visitor).await;
        }
        let name = ServerName::in_host(&host, &self.zone);
        let Some(server) = name.and_then(|name| self.roll.find(&name)) else {
            return turn_away(visitor.stream).await;
        };
        match server.hand(visitor).await {
            Ok(()) => Ok(()),
            Err(visitor) => turn_away(visitor.stream).await,
        }
    }
}

async fn turn_away(mut stream: TcpStream) -> io::Result<()> {
    stream.write_all(&NOBODY_BY_THAT_NAME).await?;
    stream.shutdown().await
}
