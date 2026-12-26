use std::any::Any;
use std::future::Future;

#[cfg(feature = "storage")]
use kroma_module_sdk::db::{Migrations, Step};

use crate::{Ctx, Events, Jobs, Router, Routes};

/// A KROMA module's server side. Every method has a default, so a module
/// writes only what it has. Its id and version are the ones its `module.json`
/// names, never written here.
pub trait Module: Send + Sync + 'static {
    /// The routes clients reach under `/api/module/<id>/`: `routes![..]` over
    /// route attributes, which the module's generated client calls, or a plain
    /// axum [`Router`] with `.into()`. A handler takes [`User`](crate::User) to
    /// know who calls.
    fn routes(&self) -> Routes {
        Routes::new()
    }

    /// The [`routes`](Self::routes) the host may ask a second instance for while
    /// this module's one instance is busy, by path, such as `/downloads`: a
    /// `GET` of one waits for no other call and no background work. That
    /// instance has its own memory and ran no [`on_enable`](Self::on_enable), so
    /// a route named here answers from the databases alone.
    fn reads(&self) -> &'static [&'static str] {
        &[]
    }

    /// The `/_port/<point>/<method>` routes answering the points `module.json`
    /// contributes. Only the host, and a peer it hands this module's port
    /// token to, reach them.
    fn points(&self) -> Router {
        Router::new()
    }

    fn jobs(&self) -> Jobs {
        Jobs::new()
    }

    fn events(&self) -> Events {
        Events::new()
    }

    /// The one value this module keeps while it runs, built once its database
    /// is migrated, before it is enabled or serves a route, and reached from
    /// every [`Ctx`] with [`Ctx::state`]. It is what only the running host
    /// knows, such as its data directory, or what outlives a request.
    fn state(&self, _ctx: &Ctx) -> impl Any + Send + Sync {}

    /// This module's own database, as its `migrations/` folder holds it:
    /// `kroma::migrations!()`. A module that writes its schema in Rust answers
    /// [`migrations`](Self::migrations) and [`steps`](Self::steps) instead.
    #[cfg(feature = "storage")]
    fn schema(&self) -> Migrations {
        Migrations {
            baseline: self.migrations(),
            steps: self.steps(),
        }
    }

    /// The baseline of this module's own database: the `IF NOT EXISTS` DDL a
    /// new file is created with.
    fn migrations(&self) -> &'static str {
        ""
    }

    /// Every change to this module's database since
    /// [`migrations`](Self::migrations), oldest first, each applied once. A
    /// step that has shipped is never edited.
    #[cfg(feature = "storage")]
    fn steps(&self) -> &'static [Step] {
        &[]
    }

    /// Called when the module is enabled, and at boot when it already is, on
    /// the host's primary instance only.
    fn on_enable(&self, _ctx: Ctx) -> impl Future<Output = ()> + Send {
        async {}
    }

    /// Called when the module is disabled, and at boot when it is, so nothing
    /// is left running.
    fn on_disable(&self, _ctx: Ctx) -> impl Future<Output = ()> + Send {
        async {}
    }
}
