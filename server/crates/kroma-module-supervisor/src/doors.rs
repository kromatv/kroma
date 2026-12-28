//! The sockets of the modules that are coming up. Each one is open before its
//! module starts, so a call made meanwhile waits there for the module to take
//! it, instead of finding nothing to call.

use std::collections::HashMap;
use std::os::unix::net::UnixListener;
use std::sync::{Mutex, MutexGuard, PoisonError};

use super::{Endpoint, Supervisor};

struct Door {
    endpoint: Endpoint,
    listener: Option<UnixListener>,
}

#[derive(Default)]
pub(crate) struct Doors(Mutex<HashMap<String, Door>>);

impl Doors {
    fn open(&self) -> MutexGuard<'_, HashMap<String, Door>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub(crate) fn endpoint_of(&self, id: &str) -> Option<Endpoint> {
        self.open().get(id).map(|door| door.endpoint.clone())
    }

    fn take(&self, id: &str) -> Option<(Endpoint, UnixListener)> {
        let mut open = self.open();
        let door = open.get_mut(id)?;
        Some((door.endpoint.clone(), door.listener.take()?))
    }
}

impl Supervisor {
    pub(crate) fn open_door(&self, id: &str) -> anyhow::Result<()> {
        let (endpoint, listener) = self.bound(id)?;
        let door = Door {
            endpoint,
            listener: Some(listener),
        };
        self.doors.open().insert(id.to_string(), door);
        Ok(())
    }

    /// Closed once the module runs, or once it will not: a socket no module took
    /// goes with it, and with it every call that waited there.
    pub(crate) fn close_door(&self, id: &str) {
        self.doors.open().remove(id);
    }

    /// The socket `id` serves on: the one already open for it, or a new one.
    pub(crate) fn socket_for(&self, id: &str) -> anyhow::Result<(Endpoint, UnixListener)> {
        self.doors.take(id).map_or_else(|| self.bound(id), Ok)
    }

    fn bound(&self, id: &str) -> anyhow::Result<(Endpoint, UnixListener)> {
        let endpoint = self.assign_endpoint(id)?;
        let listener = UnixListener::bind(&endpoint.socket)?;
        listener.set_nonblocking(true)?;
        Ok((endpoint, listener))
    }
}

#[cfg(test)]
mod tests {
    use std::os::unix::net::UnixStream;

    use crate::test_support::supervisor;

    const ID: &str = "tv.example.m";

    #[test]
    fn a_call_made_before_a_module_is_up_waits_on_the_socket_it_will_serve_on() {
        let dir = kroma_testing::temp_dir("door-waits");
        let supervisor = supervisor(dir.path());
        supervisor.open_door(ID).unwrap();
        let expected = supervisor.endpoint_of(ID).unwrap();
        let waiting = UnixStream::connect(&expected.socket);

        let (served_on, listener) = supervisor.socket_for(ID).unwrap();

        assert!(waiting.is_ok());
        assert_eq!(served_on, expected);
        assert!(listener.accept().is_ok());
    }

    #[test]
    fn a_socket_no_module_took_closes_on_who_waited_there() {
        let dir = kroma_testing::temp_dir("door-closes");
        let supervisor = supervisor(dir.path());
        supervisor.open_door(ID).unwrap();
        let expected = supervisor.endpoint_of(ID).unwrap();

        supervisor.close_door(ID);

        assert!(supervisor.endpoint_of(ID).is_none());
        assert!(UnixStream::connect(&expected.socket).is_err());
    }

    #[test]
    fn a_module_started_twice_behind_one_open_socket_gets_a_new_one_the_second_time() {
        let dir = kroma_testing::temp_dir("door-twice");
        let supervisor = supervisor(dir.path());
        supervisor.open_door(ID).unwrap();
        let first = supervisor.socket_for(ID).unwrap();

        let second = supervisor.socket_for(ID).unwrap();

        let _called = UnixStream::connect(&second.0.socket).unwrap();
        assert!(second.1.accept().is_ok());
        assert!(first.1.accept().is_err());
    }
}
