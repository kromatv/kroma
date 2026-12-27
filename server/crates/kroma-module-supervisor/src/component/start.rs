use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Context;
use kroma_http::egress::Gateway;
use kroma_module_manifest::{FsRoot, ModuleManifest};
use kroma_wasm_host::Preopen;
use tokio::task::AbortHandle;

use super::roots::declares;
use crate::gateway::{serve_gateway, ModulePolicy, Wiring};
use crate::private_folder::private_folder;
use crate::Supervisor;

mod grants;
mod serve;

pub(super) struct Start<'a> {
    pub(super) supervisor: &'a Supervisor,
    pub(super) wiring: &'a Wiring,
    pub(super) id: &'a str,
    pub(super) manifest: ModuleManifest,
    pub(super) first_party: bool,
    own_dir: PathBuf,
    kept_in: Option<PathBuf>,
    token: String,
}

/// The module a [`Start`] is for: what it declares, and whether KROMA wrote it.
pub(super) struct Subject<'a> {
    pub(super) id: &'a str,
    pub(super) manifest: ModuleManifest,
    pub(super) first_party: bool,
}

struct HeldFolders {
    roots: Vec<Preopen>,
    media: Option<Vec<PathBuf>>,
    downloads: Option<Vec<PathBuf>>,
}

impl<'a> Start<'a> {
    pub(super) fn prepared(
        supervisor: &'a Supervisor,
        wiring: &'a Wiring,
        subject: Subject<'a>,
    ) -> anyhow::Result<Self> {
        let Subject {
            id,
            manifest,
            first_party,
        } = subject;
        let own_dir = supervisor.own_dir(id);
        private_folder(&own_dir).with_context(|| format!("create '{id}'s own folder"))?;
        let kept_in = manifest
            .storage
            .as_ref()
            .map(|_| supervisor.module_databases(id))
            .transpose()?;
        Ok(Self {
            supervisor,
            wiring,
            id,
            manifest,
            first_party,
            own_dir,
            kept_in,
            token: supervisor.module_token(id),
        })
    }

    fn gateway(&self) -> anyhow::Result<(Gateway, AbortHandle)> {
        let policy = Arc::new(ModulePolicy {
            module: self.id.to_string(),
            token: self.token.clone(),
            network: self.wiring.network.0.clone(),
            no_network: self.has_no_network(),
            own_ports: self.supervisor.own_ports(),
        });
        let (address, task) = serve_gateway(&self.wiring.runtime, policy)?;
        let gateway = Gateway {
            address,
            credential: self.token.clone(),
        };
        Ok((gateway, task))
    }

    fn has_no_network(&self) -> bool {
        self.manifest.permissions.is_none()
    }

    fn adopt_tables(&self) {
        if let (true, Some(kept_in)) = (self.first_party, &self.kept_in) {
            let storage = self.manifest.storage.as_ref();
            self.supervisor
                .adopt_declared_tables(self.id, storage, kept_in);
        }
    }

    fn folders(&self) -> anyhow::Result<HeldFolders> {
        let downloads = (self.first_party && declares(&self.manifest, FsRoot::Downloads))
            .then(|| self.download_folders());
        let roots = self.roots(downloads.as_deref().unwrap_or_default())?;
        let media =
            declares(&self.manifest, FsRoot::Media).then(|| (self.wiring.folders().media)());
        Ok(HeldFolders {
            roots,
            media,
            downloads,
        })
    }

    fn download_folders(&self) -> Vec<PathBuf> {
        let folders = self.supervisor.download_folders(self.wiring.folders());
        for refused in &folders.refused {
            self.supervisor.say(
                self.id,
                &format!(
                    "WARN download folder {} is not held: it lies inside or above the server's own files",
                    refused.display()
                ),
            );
        }
        folders.held
    }
}
