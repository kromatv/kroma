//! KROMA+: the licence this server goes through KROMA's own relay with. The
//! licence service says what it is worth and gives the pass, the core opens the
//! relay with it, and this decides nothing.

mod clock;
mod held;
mod licence;
mod routes;
mod service;
#[cfg(test)]
mod tests;

use std::mem::take;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use kroma::host::HostCtx;
use kroma::prelude::*;
use kroma::serde::de::DeserializeOwned;
use kroma::serde_json::{json, Value};
use kroma::tokio;

use clock::Clock;
use held::Held;
pub(crate) use licence::Licence;
pub(crate) use routes::routes;
use service::{now, Admission, Problem};

use crate::direct::DIRECT_SETTING;
use crate::kept;

/// Where the core reads what it opens the relay with, `null` to close it.
const RELAY_SETTING: &str = "remoteRelay";
const LICENCE_FILE: &str = "licence.json";
const LOOK_EVERY: Duration = Duration::from_secs(5);

#[derive(Default)]
struct Known {
    licence: Option<Licence>,
    problem: Option<Problem>,
    clock: Clock,
    /// The next licence that runs turns the direct way in on.
    goes_direct: bool,
}

/// KROMA+ for the admin page.
#[derive(Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub struct PlusView {
    /// Whether this server has a key of its own, which a licence is held with.
    is_supported: bool,
    licence: Option<Licence>,
    /// Why the licence could not be read just now. What is shown is the last
    /// one that was.
    problem: Option<Problem>,
    /// The year paid for is over, and nobody has paid for the next one yet.
    is_unpaid: bool,
    /// A purchase page is open, and its licence is looked for.
    is_buying: bool,
}

pub(crate) struct Plus {
    licence_file: PathBuf,
    service: String,
    known: Mutex<Known>,
    turn: tokio::sync::Mutex<()>,
    watching: AtomicBool,
}

fn open_with(host: &dyn HostCtx, relay: Option<Value>) {
    host.set_settings([(RELAY_SETTING.to_string(), relay.unwrap_or(Value::Null))].into());
}

impl Plus {
    pub(crate) fn new(folder: &Path) -> Self {
        Self::at(folder, service::ORIGIN)
    }

    pub(crate) fn at(folder: &Path, service: &str) -> Self {
        let licence_file = folder.join(LICENCE_FILE);
        let known = Known {
            licence: kept::read(&licence_file).map(|held: Held| held.licence),
            ..Known::default()
        };
        Self {
            licence_file,
            service: service.to_string(),
            known: Mutex::new(known),
            turn: tokio::sync::Mutex::new(()),
            watching: AtomicBool::new(false),
        }
    }

    fn known(&self) -> MutexGuard<'_, Known> {
        self.known.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn view(&self, host: &dyn HostCtx) -> PlusView {
        let known = self.known();
        let now = now();
        PlusView {
            is_supported: host.server_key().is_some(),
            is_unpaid: known
                .licence
                .as_ref()
                .is_some_and(|held| held.is_unpaid(now)),
            licence: known.licence.clone(),
            problem: known.problem,
            is_buying: known.clock.is_buying(now),
        }
    }

    pub(crate) fn is_read(&self) {
        self.known().clock.read = now();
    }

    /// Whether the licence that comes next turns the direct way in on too.
    pub(crate) fn goes_direct(&self, is_wanted: bool) {
        self.known().goes_direct = is_wanted;
    }

    pub(crate) fn is_bought(&self) {
        self.known().clock.buying = Some(now());
    }

    pub(crate) async fn ask<T>(&self, ctx: &Ctx, act: Value) -> Result<Result<T, Problem>>
    where
        T: DeserializeOwned + Send + 'static,
    {
        let (ctx, service) = (ctx.clone(), self.service.clone());
        kroma::blocking(move || Ok(service::ask(&**ctx, &service, &act))).await
    }

    pub(crate) async fn plans(&self) -> Result<licence::PriceList> {
        let service = self.service.clone();
        kroma::blocking(move || Ok(service::plans(&service))).await
    }

    /// Asks for the licence and its pass, by `act`, and hands the pass to the
    /// core. What was known stays when nobody answers.
    pub(crate) async fn admit(&self, ctx: &Ctx, act: Value) -> Result<Option<Problem>> {
        let _turn = self.turn.lock().await;
        let answered = self.ask::<Admission>(ctx, act).await?;
        Ok(match answered {
            Ok(admission) => {
                self.settle(&**ctx, admission);
                None
            }
            Err(problem) => Some(problem),
        })
    }

    fn settle(&self, host: &dyn HostCtx, Admission { relay, licence }: Admission) {
        open_with(host, relay.clone());
        match licence.clone() {
            Some(licence) => kept::keep(&self.licence_file, &Held { licence, relay }),
            None => kept::forget(&self.licence_file),
        }
        let mut known = self.known();
        if licence.as_ref().is_some_and(Licence::is_running) {
            known.clock.buying = None;
            if take(&mut known.goes_direct) {
                host.set_settings([(DIRECT_SETTING.to_string(), json!(true))].into());
            }
        }
        known.licence = licence;
        known.problem = None;
    }

    pub(crate) async fn refresh(&self, ctx: &Ctx) -> Result<()> {
        self.known().clock.asked = now();
        let answered = self.admit(ctx, json!({ "act": "pass" })).await;
        let mut known = self.known();
        known.clock.failed = !matches!(answered, Ok(None));
        known.problem = answered?;
        Ok(())
    }

    /// Gives the licence up here: the relay closes and nobody is asked again.
    pub(crate) fn leave(&self, host: &dyn HostCtx) {
        let nothing = Admission {
            relay: None,
            licence: None,
        };
        self.settle(host, nothing);
    }

    fn is_due(&self) -> bool {
        let known = self.known();
        let state = known.licence.as_ref().map(|held| held.standing.state);
        known.clock.is_due(state, now())
    }

    /// Opens the relay with the pass of the last run, and keeps it fresh for as
    /// long as the module runs.
    pub(crate) fn watch(self: &Arc<Self>, ctx: Ctx) {
        if self.watching.swap(true, Ordering::SeqCst) {
            return;
        }
        self.resume(&**ctx);
        let plus = self.clone();
        tokio::spawn(async move {
            while plus.watching.load(Ordering::SeqCst) {
                if plus.is_due() {
                    if let Err(error) = plus.refresh(&ctx).await {
                        tracing::warn!(%error, "the KROMA+ licence could not be read");
                    }
                }
                tokio::time::sleep(LOOK_EVERY).await;
            }
        });
    }

    fn resume(&self, host: &dyn HostCtx) {
        let held: Option<Held> = kept::read(&self.licence_file);
        if let Some(relay) = held.and_then(|held| held.relay_at(now())) {
            open_with(host, Some(relay));
        }
    }

    /// Stops asking, and closes the relay.
    pub(crate) fn stop(&self, host: &dyn HostCtx) {
        if self.watching.swap(false, Ordering::SeqCst) {
            open_with(host, None);
        }
    }
}
