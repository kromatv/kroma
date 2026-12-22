use std::io;
use std::net::SocketAddr;
use std::sync::Arc;

use axum::extract::connect_info::Connected;
use axum::Router;
use axum_server::{Address, AddrListener, Handle, Server};
use kroma_tls::Shown;
use kroma_tunnel::Visit;
use tokio::sync::{mpsc, Mutex};
use tracing::warn;

/// The address the relay saw a visitor connect from.
#[derive(Debug, Clone, Copy)]
pub(super) struct SeenFrom(SocketAddr);

impl Connected<SeenFrom> for SocketAddr {
    fn connect_info(SeenFrom(address): SeenFrom) -> Self {
        address
    }
}

impl Address for SeenFrom {
    type Stream = Visit;
    type Listener = Visitors;
}

/// The visitors the relays bring, as a listener that is bound to no address.
pub(super) struct Visitors(Mutex<mpsc::Receiver<Visit>>);

impl AddrListener<Visit, SeenFrom> for Visitors {
    async fn bind_to(_: SeenFrom) -> io::Result<Self> {
        Err(io::ErrorKind::Unsupported.into())
    }

    // An address inside the house opens more here than one from the internet,
    // so a relay is not believed when it gives one.
    async fn accept_stream(&self) -> io::Result<(Visit, SeenFrom)> {
        let mut visits = self.0.lock().await;
        while let Some(visit) = visits.recv().await {
            let from = visit.from();
            if kroma_http::address::is_public(from.ip()) {
                return Ok((visit, SeenFrom(from)));
            }
            warn!("a relay brought a visitor from an address that is not public; refused");
        }
        std::future::pending().await
    }

    fn get_local_addr(&self) -> io::Result<SeenFrom> {
        Err(io::ErrorKind::Unsupported.into())
    }
}

/// Answers `visits` with `app` until the handle it returns is shut down.
pub(super) fn answer(
    visits: mpsc::Receiver<Visit>,
    app: Router,
    shown: &Arc<Shown>,
) -> anyhow::Result<Handle<SeenFrom>> {
    let handle = Handle::new();
    let server = Server::<SeenFrom>::from_listener(Visitors(Mutex::new(visits)))
        .acceptor(kroma_tls::for_the_internet(shown)?)
        .handle(handle.clone())
        .serve(app.into_make_service_with_connect_info::<SocketAddr>());
    tokio::spawn(async move {
        if let Err(why) = server.await {
            warn!("the visitors of the relays are answered no more: {why}");
        }
    });
    Ok(handle)
}
