use std::any::{type_name, Any};
use std::convert::Infallible;
use std::ops::Deref;
use std::sync::Arc;

use axum::extract::{FromRef, FromRequestParts};
use axum::http::request::Parts;
use kroma_module_host::config::ConfigError;
#[cfg(not(feature = "storage"))]
use kroma_module_host::HostCtx;
#[cfg(feature = "storage")]
use kroma_module_host::HostStorage;
use serde::de::DeserializeOwned;

#[cfg(feature = "storage")]
use crate::Database;
use crate::Result;

/// Everything a module reaches through its host:
/// [`HostCtx`](kroma_module_host::HostCtx), and [`HostStorage`] when it is
/// built with `storage`. Every host that has them is one, the running server
/// and the test double alike.
#[cfg(feature = "storage")]
pub trait ModuleHost: HostStorage {}

#[cfg(feature = "storage")]
impl<T: HostStorage> ModuleHost for T {}

/// Everything a module reaches through its host: [`HostCtx`], and
/// `HostStorage` when it is built with `storage`. Every host that has them is
/// one, the running server and the test double alike.
#[cfg(not(feature = "storage"))]
pub trait ModuleHost: HostCtx {}

#[cfg(not(feature = "storage"))]
impl<T: HostCtx> ModuleHost for T {}

/// The host as a router's state. A generic helper written against
/// `S: HostStorage` is used at `S = Host`.
pub type Host = Arc<dyn ModuleHost>;

/// A module's routes, over the [`Host`] its handlers take a [`Ctx`] from.
pub type Router = axum::Router<Host>;

/// The host, as a handler, a job or a hook reaches it: an extractor, cheap to
/// clone, and the same whether the running server or a test double is behind
/// it. Every [`HostCtx`](kroma_module_host::HostCtx) method is called through
/// it.
#[derive(Clone)]
pub struct Ctx(Host);

impl Ctx {
    pub fn new(host: impl ModuleHost) -> Self {
        Self(Arc::new(host))
    }

    /// The state [`Module::state`](crate::Module::state) built, or a `500`
    /// when it is not a `T`.
    pub fn state<T: Any + Send + Sync>(&self) -> Result<Arc<T>> {
        kroma_module_host::service::<T>(&self.0).ok_or_else(|| {
            anyhow::anyhow!("this module's state is not a {}", type_name::<T>()).into()
        })
    }

    /// This module's own settings, shaped into `T`: each setting `module.json`
    /// declares under `config`, by key, holding what the admin saved, else its
    /// default. Secrets are included. A setting with neither is absent, so its
    /// field is an `Option` or `#[serde(default)]`. Read on every call, so the
    /// call after a save holds the new value.
    pub async fn settings<T: DeserializeOwned>(&self) -> Result<T> {
        let host = self.0.clone();
        let values = crate::blocking(move || Ok(host.module_settings()?)).await?;
        Ok(serde_json::from_value(values).map_err(ConfigError::Mismatch)?)
    }

    /// This module's own database, where its migrations are applied.
    #[cfg(feature = "storage")]
    pub fn store(&self) -> Database {
        Database::new(self.0.store().clone())
    }

    /// The shared core database, scoped to the grant `module.json` declares.
    #[cfg(feature = "storage")]
    pub fn db(&self) -> Database {
        Database::new(self.0.db().clone())
    }
}

impl Deref for Ctx {
    type Target = Host;

    fn deref(&self) -> &Host {
        &self.0
    }
}

impl From<Ctx> for Host {
    fn from(ctx: Ctx) -> Self {
        ctx.0
    }
}

impl<S: Send + Sync> FromRequestParts<S> for Ctx
where
    Host: FromRef<S>,
{
    type Rejection = Infallible;

    async fn from_request_parts(_parts: &mut Parts, state: &S) -> Result<Self, Infallible> {
        Ok(Self(Host::from_ref(state)))
    }
}
