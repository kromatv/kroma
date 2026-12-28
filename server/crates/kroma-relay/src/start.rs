use std::io::Write;
use std::net::SocketAddr;
use std::os::unix::fs::OpenOptionsExt;
use std::os::unix::net::UnixDatagram;
use std::path::Path;
use std::time::Duration;

use anyhow::{anyhow, Context, Result};
use kroma_pass::Identity;
use kroma_relay::{Config, Patience, Relay, Reporter};
use rustix::process::{getrlimit, setrlimit, Resource, Rlimit};
use socket2::{Domain, Protocol, Socket, Type};
use tokio::net::TcpListener;
use tokio::signal::unix::{signal, SignalKind};
use tracing_subscriber::EnvFilter;

const BACKLOG: i32 = 4096;
const FAR: &[u8] = b"kroma_far";
const PATIENCE: Patience = Patience {
    relieved: Duration::from_secs(3600),
    alone: Duration::from_secs(2),
};
const REPORTED_EVERY: Duration = Duration::from_secs(60);

pub fn start() -> Result<()> {
    let level = EnvFilter::try_from_default_env().unwrap_or_else(|_| EnvFilter::new("info"));
    tracing_subscriber::fmt().with_env_filter(level).init();
    let installed = rustls::crypto::aws_lc_rs::default_provider().install_default();
    installed.map_err(|_| anyhow!("another TLS provider was installed first"))?;
    let config = Config::from_env()?;
    let key = own_key(&config.key_file)?;
    allow_every_socket();
    tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()?
        .block_on(run(&config, key))
}

async fn run(config: &Config, key: Identity) -> Result<()> {
    let mut told = signal(SignalKind::terminate())?;
    let listener = listener(config.listen)?;
    let at = listener.local_addr()?;
    tracing::info!(name = config.name, key = %key.public(), "the relay listens on {at}");
    let relay = Relay::new(config, key);
    if let Some(to) = &config.reports {
        tokio::spawn(Reporter::new(relay.clone(), to.clone())?.run(REPORTED_EVERY));
    }
    let stop = async move {
        tokio::select! {
            _ = told.recv() => {}
            _ = tokio::signal::ctrl_c() => {}
        }
        tracing::info!("stopping: what is being carried may finish");
    };
    say_it_is_ready();
    relay.serve(listener, (stop, PATIENCE)).await;
    Ok(())
}

fn listener(at: SocketAddr) -> Result<TcpListener> {
    let socket = Socket::new(Domain::for_address(at), Type::STREAM, Some(Protocol::TCP))?;
    socket.set_reuse_address(true)?;
    socket.set_reuse_port(true)?;
    socket.set_nonblocking(true)?;
    socket
        .bind(&at.into())
        .with_context(|| format!("{at} cannot be listened on"))?;
    let _ = socket.set_tcp_congestion(FAR).inspect_err(|_| {
        tracing::info!("visitors far away get what this machine sends with to everybody");
    });
    socket.listen(BACKLOG)?;
    Ok(TcpListener::from_std(socket.into())?)
}

fn say_it_is_ready() {
    let Some(systemd) = std::env::var_os("NOTIFY_SOCKET") else {
        return;
    };
    let told = UnixDatagram::unbound().and_then(|socket| socket.send_to(b"READY=1", systemd));
    if let Err(why) = told {
        tracing::warn!("systemd does not hear that the relay is ready: {why}");
    }
}

fn own_key(file: &Path) -> Result<Identity> {
    if !file.exists() {
        let mut seed = [0; 32];
        aws_lc_rs::rand::fill(&mut seed)?;
        std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .mode(0o600)
            .open(file)
            .and_then(|mut file| file.write_all(&seed))
            .with_context(|| format!("{} cannot be written", file.display()))?;
    }
    let seed = std::fs::read(file).with_context(|| format!("{} cannot be read", file.display()))?;
    Identity::from_seed(&seed)
}

fn allow_every_socket() {
    let most = getrlimit(Resource::Nofile).maximum;
    let raised = Rlimit {
        current: most,
        maximum: most,
    };
    let set = setrlimit(Resource::Nofile, raised);
    set.unwrap_or_else(|why| tracing::warn!("the limit on open files stays as it is: {why}"));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_key_is_made_once_and_only_its_owner_reads_it() {
        use std::os::unix::fs::PermissionsExt;
        let folder = kroma_testing::temp_dir("relay-key");
        let file = folder.path().join("key");

        let made = own_key(&file).unwrap().public();
        let read = own_key(&file).unwrap().public();

        assert_eq!(made, read);
        let mode = std::fs::metadata(&file).unwrap().permissions().mode();
        assert_eq!(mode & 0o777, 0o600);
    }

    #[test]
    fn a_key_file_that_holds_no_key_is_an_error() {
        let folder = kroma_testing::temp_dir("relay-key");
        let file = folder.path().join("key");
        std::fs::write(&file, "short").unwrap();

        assert!(own_key(&file).is_err());
        assert!(own_key(&folder.path().join("nowhere/key")).is_err());
    }

    #[tokio::test]
    async fn a_new_relay_listens_beside_the_one_it_takes_over_from() {
        let old = listener("127.0.0.1:0".parse().unwrap()).unwrap();

        let new = listener(old.local_addr().unwrap()).unwrap();

        assert_eq!(new.local_addr().unwrap(), old.local_addr().unwrap());
    }

    #[tokio::test]
    async fn an_address_that_is_not_this_machines_is_not_listened_on() {
        let why = listener("192.0.2.1:443".parse().unwrap()).unwrap_err();

        assert_eq!(why.to_string(), "192.0.2.1:443 cannot be listened on");
    }
}
