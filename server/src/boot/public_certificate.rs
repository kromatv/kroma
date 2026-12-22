//! The certificate an authority signs for the address the router forwards to
//! this server, looked after for as long as the HTTPS listener runs.

use std::sync::Arc;
use std::time::Duration;

use kroma_engine::services::direct::{PublicRoute, internet_address};
use kroma_engine::state::SharedState;
use kroma_tls::{Authority, Keeper, LETS_ENCRYPT, Shown, Standing};

const LOOK_EVERY: Duration = Duration::from_secs(30);

pub fn keep(state: SharedState, shown: Arc<Shown>) {
    let folder = state.config.tls_dir();
    let directory = state.config.acme_directory.as_deref();
    let authority = Authority::new(
        directory.unwrap_or(LETS_ENCRYPT).to_string(),
        folder.join("account.json"),
    );
    let mut keeper = Keeper::new(folder, authority, shown);
    tokio::spawn(async move {
        loop {
            tend(&state, &mut keeper).await;
            tokio::time::sleep(LOOK_EVERY).await;
        }
    });
}

async fn tend(state: &SharedState, keeper: &mut Keeper) {
    let ip = internet_address(&state.settings);
    if ip.is_some() && state.direct.public_route() == PublicRoute::Closed {
        state.direct.set_public_route(PublicRoute::Asking);
    }
    let standing = keeper.tend(ip, kroma_engine::services::jobs::now_ms()).await;
    state.direct.set_public_route(route(standing));
}

fn route(standing: Standing) -> PublicRoute {
    match standing {
        Standing::Idle => PublicRoute::Closed,
        Standing::Signed { ip, until_ms } => PublicRoute::Open { ip, until_ms },
        Standing::Failed { why, retry_ms } => PublicRoute::Refused { why, retry_ms },
    }
}
