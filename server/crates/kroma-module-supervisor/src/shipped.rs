//! What the folder of an installed module says beside its manifest, read once
//! and kept until that folder changes, so a listing waits for no disk.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use super::manifests::packaged_icon;
use super::{Origin, Supervisor};

/// What an installed module's folder says beside its `module.json`.
#[derive(Debug, Clone)]
pub struct Shipped {
    pub origin: Origin,
    /// It ships a component, which a library module does not.
    pub component: bool,
    /// See [`Supervisor::is_native_build`].
    pub native_build: bool,
    icon: Option<(&'static str, Vec<u8>)>,
}

#[derive(Default)]
pub(crate) struct ShippedCache(Mutex<HashMap<String, Arc<Shipped>>>);

impl ShippedCache {
    fn held(&self) -> MutexGuard<'_, HashMap<String, Arc<Shipped>>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn forget(&self, id: &str) {
        self.held().remove(id);
    }

    #[cfg(any(test, feature = "testing"))]
    pub(crate) fn forget_all(&self) {
        self.held().clear();
    }
}

impl Supervisor {
    /// What `id`'s folder says, for a listing. What starts or replaces a module
    /// reads its folder instead, with [`origin`](Self::origin).
    pub fn shipped(&self, id: &str) -> Arc<Shipped> {
        let mut held = self.shipped.held();
        let read = || {
            Arc::new(Shipped {
                origin: self.origin(id),
                component: self.has_component(id),
                native_build: self.is_native_build(id),
                icon: packaged_icon(&self.installed_dir(id)),
            })
        };
        held.entry(id.to_string()).or_insert_with(read).clone()
    }

    /// A runtime-installed module's packaged icon bytes, svg preferred over png.
    pub fn icon(&self, id: &str) -> Option<(&'static str, Vec<u8>)> {
        let listed = self.installed_manifests().iter().any(|m| m.id == id);
        listed.then(|| self.shipped(id))?.icon.clone()
    }

    /// Reads what a page shows of every installed module into memory, so the
    /// first one after a start or an install waits for none of their files.
    pub fn read_listings_ahead(&self) {
        for id in self.installed_ids() {
            self.shipped(&id);
            self.frontend(&id);
        }
        self.notification_types();
        self.ui_actions();
    }
}

#[cfg(test)]
mod tests;
