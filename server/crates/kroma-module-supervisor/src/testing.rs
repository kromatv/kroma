//! Stand-ins for running modules, for the tests of this crate and the ones
//! above it.

use std::path::Path;

use crate::{Endpoint, Supervisor};

/// Serves `app` on a Unix socket at `socket`, as a running module answers.
/// Call it inside a Tokio runtime.
pub fn serve_on(app: axum::Router, socket: &Path) -> Endpoint {
    let listener = tokio::net::UnixListener::bind(socket).expect("bind the stand-in's socket");
    tokio::spawn(async move {
        axum::serve(listener, app)
            .await
            .expect("serve the stand-in");
    });
    Endpoint {
        socket: socket.to_path_buf(),
    }
}

/// A `.kmod` holding `files`, each at its path, as its author would upload it.
pub fn bundle(files: &[(&str, &[u8])]) -> Vec<u8> {
    let mut archive = tar::Builder::new(Vec::new());
    for (path, content) in files {
        let mut header = tar::Header::new_gnu();
        header.set_size(content.len() as u64);
        header.set_mode(0o600);
        archive
            .append_data(&mut header, path, *content)
            .expect("a file in the bundle");
    }
    archive.into_inner().expect("a whole bundle")
}

impl Supervisor {
    /// Makes every registry document read so far one that is due to be read
    /// again.
    pub fn catalogs_grow_old(&self) {
        self.documents.grow_old();
    }

    /// Answers for `id` as if it had just been installed and started, with
    /// `app` served on the socket a running module gets, until the supervisor
    /// is dropped.
    pub fn stand_in(&self, id: &str, app: axum::Router) -> Endpoint {
        self.invalidate_manifests();
        let assigned = self
            .assign_endpoint(id)
            .expect("prepare the stand-in's socket");
        let endpoint = serve_on(app, &assigned.socket);
        self.stand_ins
            .write()
            .unwrap()
            .insert(id.to_string(), endpoint.clone());
        endpoint
    }
}
