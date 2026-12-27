//! A direct way in from the internet: the router forwards KROMA's HTTPS port
//! to this machine over UPnP, for a lease KROMA keeps renewing, and closes it
//! again when the admin turns it off.

mod address;
mod discover;
mod opening;
mod router;
mod soap;
mod status;
mod wish;
mod xml;

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, PoisonError};
use std::time::{Duration, Instant};

use kroma::host::run_blocking;
use kroma::tokio;
use tracing::info;

pub(crate) use discover::{HostLan, Neighbourhood};
use discover::{heard_gateways, searched_gateways};
use opening::{CHECKED_PORT, Held, Opening, map};
use router::Router;
use soap::{Failure, PORT_TAKEN};
use status::behind_another_router;
pub use status::{DirectState, DirectStatus};
pub(crate) use wish::{DIRECT_SETTING, Wish};

use crate::kept;

const ROUTER_FILE: &str = "router.json";

/// Where the core reads the address a router forwards to it from.
pub(crate) const ADDRESS_SETTING: &str = "remoteDirectAddress";

#[derive(Debug, Clone, Copy)]
pub(crate) struct Pace {
    pub(crate) renew: Duration,
    pub(crate) retry: Duration,
    pub(crate) search_every: Duration,
    pub(crate) patience: Duration,
    /// How long a server may take to start its HTTPS listener.
    pub(crate) https_patience: Duration,
}

impl Default for Pace {
    fn default() -> Self {
        Self {
            renew: Duration::from_secs(300),
            retry: Duration::from_secs(30),
            search_every: Duration::from_secs(60),
            patience: Duration::from_secs(600),
            https_patience: Duration::from_secs(15),
        }
    }
}

pub(crate) struct Direct {
    lan: Arc<dyn Neighbourhood>,
    /// The router found last time, so a restart does not wait for one that only
    /// announces itself every few minutes.
    router_file: PathBuf,
    pace: Pace,
    opening: Mutex<Opening>,
    status: Mutex<DirectStatus>,
    busy: AtomicBool,
    closed: AtomicBool,
}

impl Direct {
    pub(crate) fn new(folder: &Path, lan: Arc<dyn Neighbourhood>, pace: Pace) -> Self {
        Self {
            lan,
            router_file: folder.join(ROUTER_FILE),
            pace,
            opening: Mutex::new(Opening::default()),
            status: Mutex::new(DirectStatus::default()),
            busy: AtomicBool::new(false),
            closed: AtomicBool::new(false),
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
        self.closed.store(true, Ordering::SeqCst);
        let direct = self.clone();
        let _ = run_blocking(move || direct.step(Wish::Off)).await;
    }

    pub(crate) fn resume(&self) {
        self.closed.store(false, Ordering::SeqCst);
    }

    pub(crate) fn step(&self, wish: Wish) {
        let mut opening = self.opening.lock().unwrap_or_else(PoisonError::into_inner);
        if self.closed.load(Ordering::SeqCst) && wish != Wish::Off {
            return;
        }
        match wish {
            Wish::Open(port) => {
                opening.https_awaited_since = None;
                self.open(&mut opening, port);
            }
            Wish::HttpsOff => self.wait_for_https(&mut opening),
            Wish::Off => {
                opening.release();
                opening.https_awaited_since = None;
                self.show(DirectStatus::default());
            }
        }
    }

    fn wait_for_https(&self, opening: &mut Opening) {
        opening.release();
        let since = *opening.https_awaited_since.get_or_insert_with(Instant::now);
        let state = if since.elapsed() < self.pace.https_patience {
            DirectState::Searching
        } else {
            DirectState::HttpsOff
        };
        self.show(DirectStatus::of(state, None));
    }

    fn open(&self, opening: &mut Opening, port: u16) {
        if opening.settled(port, self.pace.renew) {
            return;
        }
        if opening.leads_elsewhere(port) {
            opening.release();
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
                opening.hold(Held {
                    router,
                    outside,
                    inside: port,
                    renewed: Instant::now(),
                });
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
                kept::forget(&self.router_file);
                DirectState::Unreachable
            }
        };
        opening.held = None;
        opening.next_try = Some(Instant::now() + self.pace.retry);
        self.show(DirectStatus::of(state, Some(failure.to_string())));
    }

    fn router(&self, opening: &mut Opening) -> Option<Router> {
        if opening.router.is_none() {
            opening.router = kept::read(&self.router_file);
        }
        if opening.router.is_none() {
            match self.find(opening) {
                Ok(Some(router)) => {
                    kept::keep(&self.router_file, &router);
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

#[cfg(test)]
pub(crate) mod street;
#[cfg(test)]
mod tests;
