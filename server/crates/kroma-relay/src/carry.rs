use std::io;
use std::net::Shutdown;

use socket2::SockRef;
use tokio::net::TcpStream;

use crate::licence::Licence;
use crate::pipe::Pipe;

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
    loop {
        licence.turn().await;
        from.readable().await?;
        let mut pipe = Pipe::take()?;
        let took = match pipe.fill(from) {
            Err(e) if e.kind() == io::ErrorKind::WouldBlock => {
                pipe.give_back();
                continue;
            }
            took => took?,
        };
        if took == 0 {
            pipe.give_back();
            return hang_up(to);
        }
        licence.carried(took);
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
