use std::sync::{Arc, Mutex};

use kroma_requests::testing::{Asked, reply_with, serve};

pub(crate) struct RecordingServer {
    base: String,
    seen: Arc<Mutex<Vec<Asked>>>,
}

impl RecordingServer {
    pub(crate) fn replying(status: u16, body: &str) -> Self {
        Self::serving(status, String::new(), body)
    }

    pub(crate) fn redirecting_to(location: &str) -> Self {
        Self::serving(307, format!("Location: {location}\r\n"), "")
    }

    fn serving(status: u16, headers: String, body: &str) -> Self {
        let seen: Arc<Mutex<Vec<Asked>>> = Arc::default();
        let (log, body) = (Arc::clone(&seen), body.to_string());
        let base = serve(move |stream, asked| {
            log.lock().unwrap().push(asked);
            reply_with(stream, (status, &headers), body.as_bytes());
        });
        Self { base, seen }
    }

    pub(crate) fn base(&self) -> &str {
        &self.base
    }

    pub(crate) fn requests(&self) -> Vec<Asked> {
        self.seen.lock().unwrap().clone()
    }
}
