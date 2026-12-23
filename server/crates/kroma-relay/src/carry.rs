use std::io;
use std::net::Shutdown;
use std::time::Duration;

use socket2::SockRef;
use tokio::net::TcpStream;
use tokio::time::timeout;

use crate::door::late;
use crate::flow::Flow;
use crate::licence::Licence;

/// Copies bytes both ways between a visitor and a server until each side has
/// said its last, at the pace the licence allows and on its account. Fails if
/// the visitor says nothing within `grace`.
pub(crate) async fn carry(
    (visitor, grace): (&TcpStream, Duration),
    server: &TcpStream,
    licence: &Licence,
) -> io::Result<()> {
    let said = async {
        timeout(grace, visitor.peek(&mut [0])).await.map_err(late)??;
        one_way(visitor, server, licence).await
    };
    tokio::try_join!(one_way(server, visitor, licence), said)?;
    Ok(())
}

async fn one_way(from: &TcpStream, to: &TcpStream, licence: &Licence) -> io::Result<()> {
    let mut flow = Flow::of(from);
    loop {
        licence.turn().await;
        let Some(mut pipe) = flow.next().await? else {
            return hang_up(to);
        };
        licence.carried(pipe.holding());
        pipe.drain(to).await?;
        pipe.give_back();
    }
}

fn hang_up(to: &TcpStream) -> io::Result<()> {
    match SockRef::from(to).shutdown(Shutdown::Write) {
        Err(e) if e.kind() != io::ErrorKind::NotConnected => Err(e),
        _ => Ok(()),
    }
}

#[cfg(test)]
#[allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]
mod tests {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;
    use tokio::time::sleep;

    use super::*;

    const GRACE: Duration = Duration::from_millis(100);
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
        let (_answerer, server) = two_ends().await;
        let licence = Licence::default();

        let carried = timeout(LONG, carry((&visitor, GRACE), &server, &licence)).await;

        let why = carried.unwrap().unwrap_err();
        assert_eq!(why.kind(), io::ErrorKind::TimedOut);
    }

    #[tokio::test]
    async fn a_visitor_that_spoke_once_is_never_let_go() {
        for _ in 0..20 {
            let (mut caller, visitor) = two_ends().await;
            let (mut answerer, server) = two_ends().await;
            let licence = Licence::default();
            let quiet_after_one_word = async {
                sleep(GRACE / 4).await;
                caller.write_all(b"x").await.unwrap();
                answerer.read_exact(&mut [0]).await.unwrap();
                sleep(GRACE * 2).await;
            };

            tokio::select! {
                biased;
                _ = carry((&visitor, GRACE), &server, &licence) => panic!("cut"),
                () = quiet_after_one_word => {}
            }
        }
    }
}
