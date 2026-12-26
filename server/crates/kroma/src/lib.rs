//! The one crate a KROMA module depends on.
//!
//! A module is a type implementing [`Module`], and its component's whole `main`
//! is [`main!`]:
//!
//! ```ignore
//! use kroma::prelude::*;
//!
//! pub struct Notes;
//!
//! impl Module for Notes {
//!     fn routes(&self) -> Routes {
//!         routes![list]
//!     }
//! }
//!
//! #[kroma::dto]
//! pub struct Note {
//!     id: i64,
//!     body: String,
//! }
//!
//! #[kroma::get("/notes/{item}")]
//! async fn list(ctx: Ctx, user: User, item: String) -> Result<Vec<Note>> {
//!     let sql = "SELECT id, body FROM notes WHERE user_id = ?1 AND item_id = ?2";
//!     Ok(ctx.store().all(sql, (user.id.clone(), item)).await?)
//! }
//!
//! // src/main.rs
//! kroma::main!(kroma_notes::Notes);
//! ```

#[cfg(all(feature = "storage", target_family = "wasm"))]
extern crate kroma_sqlite_guest as rusqlite;

extern crate self as kroma;

mod adapter;
mod blocking;
mod ctx;
#[cfg(feature = "storage")]
mod database;
mod error;
mod events;
mod jobs;
mod module;
pub mod point;
pub mod points;
mod reply;
mod routes;
#[cfg(feature = "testing")]
pub mod testing;
pub mod ui;
mod user;

pub use blocking::blocking;
pub use ctx::{Ctx, Host, ModuleHost, Router};
#[cfg(feature = "storage")]
pub use database::Database;
pub use error::{Error, Result};
pub use events::Events;
pub use jobs::{JobFn, Jobs};
pub use kroma_macros::{contract, test};
pub use module::Module;
pub use reply::Reply;
pub use routes::{Answer, Routes, Types, Wire};
pub use user::User;

pub use anyhow;
pub use axum;
#[cfg(feature = "storage")]
pub use kroma_module_sdk::db;
#[cfg(feature = "storage")]
pub use kroma_module_sdk::migrations;
#[cfg(feature = "transcode")]
pub use kroma_module_sdk::media;
pub use kroma_macros::{delete, dto, get, post, put, routes, Wire};
pub use kroma_module_sdk::{domain, embedded_locales, host, http, i18n, pinned, primitives};
pub use serde;
pub use serde_json;
pub use tokio;
pub use tracing;

type BoxFuture<T> = std::pin::Pin<Box<dyn std::future::Future<Output = T> + Send>>;

/// What a module file starts with: `use kroma::prelude::*;`.
pub mod prelude {
    pub use crate::{Ctx, Error, Events, Jobs, Module, Reply, Result, Router, Routes, User};
    pub use kroma_macros::routes;
    pub use axum::extract::{Path, Query};
    pub use axum::http::StatusCode;
    pub use axum::routing::{delete, get, patch, post, put};
    pub use axum::Json;
    pub use kroma_module_host::HostCtx as _;
    #[cfg(feature = "storage")]
    pub use crate::db::Migrations;
    #[cfg(feature = "storage")]
    pub use kroma_module_host::HostStorage as _;
    pub use kroma_module_wire::Permission;
    pub use serde::{Deserialize, Serialize};
    pub use std::any::Any;
}

/// This module's id, as its `module.json` names it, in a `&'static str` a
/// `const` can hold.
#[macro_export]
macro_rules! id {
    () => {
        $crate::__private::module_field!(id)
    };
}

/// This module's version, as its `module.json` names it, in a `&'static str` a
/// `const` can hold: what it reports of itself, never the crate's own.
#[macro_export]
macro_rules! version {
    () => {
        $crate::__private::module_field!(version)
    };
}

/// A module component's whole `main`, in its `src/main.rs`:
/// `kroma::main!(kroma_notes::Notes);`. The module's id is the one its
/// `module.json` names. `module` is evaluated each time the runtime asks for
/// the module, so it is a value as cheap as a unit struct. Built for any
/// target but a WebAssembly component, the crate compiles, so its tests run,
/// and refuses to start; run with `--api`, it prints its route table.
#[macro_export]
macro_rules! main {
    ($module:expr $(,)?) => {
        #[cfg(target_family = "wasm")]
        $crate::__private::module_main!(
            |host: &$crate::__private::RemoteHost| $crate::__private::wire(&$module, host),
            vec![$crate::__private::adapt($module, $crate::id!())],
        );

        #[cfg(not(target_family = "wasm"))]
        fn main() -> ::std::process::ExitCode {
            $crate::__private::native_main(&$module)
        }
    };
}

#[doc(hidden)]
pub mod __private {
    pub use crate::adapter::adapt;
    #[cfg(target_family = "wasm")]
    pub use crate::adapter::wire;
    pub use crate::routes::*;
    pub use kroma_module_wire::Permission;
    pub use kroma_macros::module_field;
    pub use kroma_module_runtime::{module_main, RemoteHost};
}
