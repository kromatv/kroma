use std::io;
use std::net::Shutdown;

use socket2::SockRef;
use tokio::net::TcpStream;

use crate::flow::Flow;
use crate::licence::Licence;

/// Copies bytes both ways between a visitor and a server until each side has
/// said its last, at the pace the licence allows and on its account.
pub(crate) async fn carry(
    visitor: &TcpStream,
    server: &TcpStream,
    licence: &Licence,
) -> io::Result<()> {
    tokio::try_join!(
        one_way(server, visitor, licence),
        one_way(visitor, server, licence)
    )?;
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
