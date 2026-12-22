//! A direct way in from the internet: the router forwards KROMA's HTTPS port
//! to this machine over UPnP, for a lease KROMA keeps renewing, and closes it
//! again when the admin turns it off.

mod address;
mod discover;
mod remembered;
mod router;
mod soap;
mod xml;

use std::net::Ipv4Addr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use kroma::host::{HostCtx, run_blocking};
use kroma::tokio;
use serde::Serialize;
use tracing::info;

pub(crate) use discover::{HostLan, Neighbourhood};
use discover::{heard_gateways, searched_gateways};
use router::{Mapping, Router};
use soap::{Failure, PERMANENT_LEASES_ONLY, PORT_TAKEN};

const LEASE_SECS: u32 = 3600;
const HTTPS_PORT: u16 = 4443;
const CHECKED_PORT: u16 = 443;

/// Where the core reads the address a router forwards to it from.
pub(crate) const ADDRESS_SETTING: &str = "remoteDirectAddress";

#[derive(Debug, Clone, Copy)]
pub(crate) struct Pace {
    pub(crate) renew: Duration,
    pub(crate) retry: Duration,
    pub(crate) search_every: Duration,
    pub(crate) patience: Duration,
}

impl Default for Pace {
    fn default() -> Self {
        Self {
            renew: Duration::from_secs(900),
            retry: Duration::from_secs(30),
            search_every: Duration::from_secs(60),
            patience: Duration::from_secs(600),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Wish {
    Off,
    HttpsOff,
    Open(u16),
}

impl Wish {
    pub(crate) fn of(host: &dyn HostCtx) -> Self {
        if !host.setting_bool("remoteDirect", false) {
            return Self::Off;
        }
        if !host.setting_bool("httpsEnabled", false) {
            return Self::HttpsOff;
        }
        let port = u16::try_from(host.setting_i64("httpsPort", HTTPS_PORT.into()))
            .ok()
            .filter(|port| *port > 0);
        Self::Open(port.unwrap_or(HTTPS_PORT))
    }
}

/// Where the direct way in stands.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum DirectState {
    #[default]
    Off,
    HttpsOff,
    Searching,
    NoRouter,
    Open,
    Taken,
    Refused,
    Unreachable,
}

/// The direct way in, for the admin page.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct DirectStatus {
    pub state: DirectState,
    pub address: Option<String>,
    pub behind_another_router: bool,
    /// Whether an authority can sign a certificate for the address.
    pub certifiable: bool,
    pub detail: Option<String>,
}

impl DirectStatus {
    fn of(state: DirectState, detail: Option<String>) -> Self {
        Self {
            state,
            detail,
            ..Self::default()
        }
    }
}

struct Held {
    router: Router,
    outside: u16,
    inside: u16,
    renewed: Instant,
}

#[derive(Default)]
struct Opening {
    router: Option<Router>,
    held: Option<Held>,
    looking_since: Option<Instant>,
    searched: Option<Instant>,
    next_try: Option<Instant>,
}

pub(crate) struct Direct {
    lan: Arc<dyn Neighbourhood>,
    folder: PathBuf,
    pace: Pace,
    opening: Mutex<Opening>,
    status: Mutex<DirectStatus>,
    busy: AtomicBool,
}

fn behind_another_router(address: &str) -> bool {
    address.parse::<Ipv4Addr>().is_ok_and(|ip| {
        let [first, second, ..] = ip.octets();
        ip.is_private() || (first == 100 && (64..128).contains(&second))
    })
}

fn map(router: &Router, inside: u16, client: &str) -> Result<u16, Failure> {
    let mapping = |outside| Mapping {
        outside,
        inside,
        client,
        lease: LEASE_SECS,
    };
    match lease(router, mapping(CHECKED_PORT)) {
        Err(Failure::Refused { .. }) if inside != CHECKED_PORT => {
            lease(router, mapping(inside)).map(|()| inside)
        }
        opened => opened.map(|()| CHECKED_PORT),
    }
}

fn lease(router: &Router, mapping: Mapping<'_>) -> Result<(), Failure> {
    match router.open(mapping) {
        Err(Failure::Refused {
            code: PERMANENT_LEASES_ONLY,
            ..
        }) => router.open(Mapping {
            lease: 0,
            ..mapping
        }),
        opened => opened,
    }
}

impl Direct {
    pub(crate) fn new(folder: &Path, lan: Arc<dyn Neighbourhood>, pace: Pace) -> Self {
        Self {
            lan,
            folder: folder.to_path_buf(),
            pace,
            opening: Mutex::new(Opening::default()),
            status: Mutex::new(DirectStatus::default()),
            busy: AtomicBool::new(false),
        }
    }

    /// The address the internet reaches this server at, empty when it does not.
    pub(crate) fn reached_at(&self) -> String {
        let status = self.status();
        if status.behind_another_router {
            return String::new();
        }
        status.address.unwrap_or_default()
    }

    pub(crate) fn status(&self) -> DirectStatus {
        self.status
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
            .clone()
    }

    fn show(&self, status: DirectStatus) {
        *self.status.lock().unwrap_or_else(PoisonError::into_inner) = status;
    }

    pub(crate) fn reconcile(self: &Arc<Self>, wish: Wish) {
        if wish == Wish::Off && self.status().state == DirectState::Off {
            return;
        }
        if self.busy.swap(true, Ordering::SeqCst) {
            return;
        }
        let direct = self.clone();
        tokio::spawn(async move {
            let worker = direct.clone();
            let _ = run_blocking(move || worker.step(wish)).await;
            direct.busy.store(false, Ordering::SeqCst);
        });
    }

    pub(crate) async fn close(self: &Arc<Self>) {
        let direct = self.clone();
        let _ = run_blocking(move || direct.step(Wish::Off)).await;
    }

    pub(crate) fn step(&self, wish: Wish) {
        let mut opening = self.opening.lock().unwrap_or_else(PoisonError::into_inner);
        match wish {
            Wish::Open(port) => self.open(&mut opening, port),
            Wish::HttpsOff => {
                release(&mut opening);
                self.show(DirectStatus::of(DirectState::HttpsOff, None));
            }
            Wish::Off => {
                release(&mut opening);
                self.show(DirectStatus::default());
            }
        }
    }

    fn open(&self, opening: &mut Opening, port: u16) {
        let fresh = |held: &Held| held.inside == port && held.renewed.elapsed() < self.pace.renew;
        let waiting = opening.next_try.is_some_and(|at| Instant::now() < at);
        if waiting || opening.held.as_ref().is_some_and(fresh) {
            return;
        }
        if opening
            .held
            .as_ref()
            .is_some_and(|held| held.inside != port)
        {
            release(opening);
        }
        let Some(router) = self.router(opening) else {
            return;
        };
        let Some(client) = self.lan.address() else {
            let detail = "this machine has no address on the local network".to_string();
            self.show(DirectStatus::of(DirectState::Unreachable, Some(detail)));
            return;
        };
        match map(&router, port, &client) {
            Ok(outside) => {
                self.show_open(&router, outside);
                let held = Held {
                    router,
                    outside,
                    inside: port,
                    renewed: Instant::now(),
                };
                let before = opening.held.replace(held);
                if let Some(before) = before.filter(|before| before.outside != outside) {
                    let _ = before.router.close(before.outside);
                }
            }
            Err(failure) => self.failed(opening, &failure),
        }
    }

    fn show_open(&self, router: &Router, port: u16) {
        let (public, detail) = match router.public_address() {
            Ok(ip) => (Some(ip), None),
            Err(failure) => (None, Some(failure.to_string())),
        };
        let behind_another_router = public.as_deref().is_some_and(behind_another_router);
        if self.status().state != DirectState::Open {
            info!("remote access: the router forwards port {port} to this machine");
        }
        self.show(DirectStatus {
            state: DirectState::Open,
            behind_another_router,
            certifiable: port == CHECKED_PORT && public.is_some() && !behind_another_router,
            address: public.map(|ip| format!("{ip}:{port}")),
            detail,
        });
    }

    fn failed(&self, opening: &mut Opening, failure: &Failure) {
        let state = match failure {
            Failure::Refused {
                code: PORT_TAKEN, ..
            } => DirectState::Taken,
            Failure::Refused { .. } => DirectState::Refused,
            Failure::Unreachable(_) => {
                opening.router = None;
                remembered::forget(&self.folder);
                DirectState::Unreachable
            }
        };
        opening.held = None;
        opening.next_try = Some(Instant::now() + self.pace.retry);
        self.show(DirectStatus::of(state, Some(failure.to_string())));
    }

    fn router(&self, opening: &mut Opening) -> Option<Router> {
        if opening.router.is_none() {
            opening.router = remembered::read(&self.folder);
        }
        if opening.router.is_none() {
            match self.find(opening) {
                Ok(Some(router)) => {
                    remembered::keep(&self.folder, &router);
                    opening.router = Some(router);
                }
                Ok(None) => self.show_looking(opening, None),
                Err(trouble) => self.show_looking(opening, Some(trouble)),
            }
        }
        opening.router.clone()
    }

    fn find(&self, opening: &mut Opening) -> Result<Option<Router>, String> {
        let heard = heard_gateways(&*self.lan);
        let mut locations = heard.clone().unwrap_or_default();
        if opening
            .searched
            .is_none_or(|at| at.elapsed() >= self.pace.search_every)
        {
            opening.searched = Some(Instant::now());
            locations.extend(searched_gateways(&*self.lan)?);
        }
        let mut trouble = heard.err();
        for location in &locations {
            match Router::described_at(location) {
                Ok(router) => return Ok(Some(router)),
                Err(failure) => trouble = Some(failure.to_string()),
            }
        }
        trouble.map_or(Ok(None), Err)
    }

    fn show_looking(&self, opening: &mut Opening, trouble: Option<String>) {
        let since = *opening.looking_since.get_or_insert_with(Instant::now);
        let state = if since.elapsed() < self.pace.patience {
            DirectState::Searching
        } else {
            DirectState::NoRouter
        };
        opening.next_try = Some(Instant::now() + self.pace.retry);
        self.show(DirectStatus::of(state, trouble));
    }
}

fn release(opening: &mut Opening) {
    if let Some(held) = opening.held.take() {
        let _ = held.router.close(held.outside);
    }
    opening.looking_since = None;
    opening.next_try = None;
}

#[cfg(test)]
pub(crate) mod street;
#[cfg(test)]
mod tests;
