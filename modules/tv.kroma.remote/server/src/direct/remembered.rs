//! The router found last time, kept in the module's folder so a restart does
//! not wait for a router that only announces itself every few minutes.

use std::fs;
use std::path::Path;

use super::router::Router;

const FILE: &str = "router.json";

pub(crate) fn read(folder: &Path) -> Option<Router> {
    let bytes = fs::read(folder.join(FILE)).ok()?;
    serde_json::from_slice(&bytes).ok()
}

pub(crate) fn keep(folder: &Path, router: &Router) {
    if let Ok(bytes) = serde_json::to_vec(router) {
        let _ = fs::create_dir_all(folder);
        let _ = fs::write(folder.join(FILE), bytes);
    }
}

pub(crate) fn forget(folder: &Path) {
    let _ = fs::remove_file(folder.join(FILE));
}

#[cfg(test)]
mod tests {
    use kroma::host::HostCtx;
    use kroma::testing::StubHost;

    use super::*;

    #[test]
    fn a_kept_router_is_read_back_until_it_is_forgotten() {
        let host = StubHost::new();
        let router = Router {
            control: "http://192.168.1.1:60000/ctl".into(),
            service: "urn:x".into(),
        };

        keep(host.data_dir(), &router);
        let read_back = read(host.data_dir());
        forget(host.data_dir());

        assert_eq!(read_back, Some(router));
        assert_eq!(read(host.data_dir()), None);
    }

    #[test]
    fn a_file_that_is_not_a_router_reads_as_none() {
        let host = StubHost::new();
        fs::write(host.data_dir().join(FILE), b"{\"control\":1}").unwrap();

        assert_eq!(read(host.data_dir()), None);
    }
}
