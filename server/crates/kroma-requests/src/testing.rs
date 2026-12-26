//! A fake TMDB, for the tests of what goes through it, here and in the core.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;

use kroma_module_host::HostStorage;

use crate::model::{MediaRequest, RequestStatus};
use crate::tmdb::{test_override, Reader};

/// The notification a request's transition raises, through `state`'s own delivery.
pub fn notify_requester<S: HostStorage>(state: &S, req: &MediaRequest, status: RequestStatus) {
    crate::lifecycle::notify_requester(state, req, status);
}

/// TMDB as a test reads it, in `language`.
pub fn reader(language: &str) -> Reader<'_> {
    Reader::new("key", language)
}

/// A fake TMDB, for the services that go through it.
///
/// The base is a test-only override on [`crate::tmdb`], so the real client code
/// runs - the api_key param, the JSON decode - against a server on localhost.
/// Points itself at the current thread on construction and releases it on drop,
/// so parallel tests never share a base.
pub struct FakeTmdb {
    seen: Arc<std::sync::Mutex<Vec<String>>>,
    gate: Option<std::sync::MutexGuard<'static, ()>>,
}

static SHARED_TMDB: std::sync::Mutex<()> = std::sync::Mutex::new(());

impl FakeTmdb {
    /// `route` maps a request path (e.g. `/movie/603`) to `(status, body)`.
    pub fn start(route: impl Fn(&str) -> (u16, serde_json::Value) + Send + 'static) -> Self {
        let (base, seen) = serve_json(route);
        test_override::set(&base);
        Self { seen, gate: None }
    }

    /// Like [`FakeTmdb::start`], but visible to threads the code under test
    /// spawns. Holds a process-wide gate, so tests using it run one at a time.
    pub fn start_shared(route: impl Fn(&str) -> (u16, serde_json::Value) + Send + 'static) -> Self {
        let gate = SHARED_TMDB
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner);
        let (base, seen) = serve_json(route);
        test_override::set_shared(Some(&base));
        Self {
            seen,
            gate: Some(gate),
        }
    }

    /// Every request path this fake received, query string included.
    pub fn requests(&self) -> Vec<String> {
        self.seen.lock().unwrap().clone()
    }
}

impl Drop for FakeTmdb {
    fn drop(&mut self) {
        if self.gate.is_some() {
            test_override::set_shared(None);
        }
        test_override::clear();
    }
}

type Seen = Arc<std::sync::Mutex<Vec<String>>>;

/// A local HTTP server answering every GET with `route(path)`, as JSON. Returns
/// its base URL and every request target it received, query string included.
pub fn serve_json(
    route: impl Fn(&str) -> (u16, serde_json::Value) + Send + 'static,
) -> (String, Seen) {
    serve_bytes(move |path| {
        let (status, body) = route(path);
        (status, body.to_string().into_bytes())
    })
}

/// Like [`serve_json`], but answering with the raw bytes `route(path)` returns.
pub fn serve_bytes(route: impl Fn(&str) -> (u16, Vec<u8>) + Send + 'static) -> (String, Seen) {
    let seen = Seen::default();
    let log = Arc::clone(&seen);
    let base = serve(move |stream, asked| {
        let path = asked.target.split('?').next().unwrap_or("").to_string();
        log.lock().unwrap().push(asked.target);
        let (status, body) = route(&path);
        reply(stream, status, &body);
    });
    (base, seen)
}

/// A request a local server was sent, the names of its headers in lower case.
#[derive(Clone)]
pub struct Asked {
    pub target: String,
    pub headers: HashMap<String, String>,
    pub body: String,
}

impl Asked {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers.get(name).map(String::as_str)
    }
}

/// A local HTTP server handing `on` each request it reads, with the stream to
/// [`reply`] on. Returns its base URL.
pub fn serve(on: impl Fn(&TcpStream, Asked) + Send + 'static) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
    let base = format!("http://{}", listener.local_addr().unwrap());
    std::thread::spawn(move || {
        for stream in listener.incoming().map_while(Result::ok) {
            if let Some(asked) = read(&stream) {
                on(&stream, asked);
            }
        }
    });
    base
}

/// Answers a request with `status` and a JSON `body`.
pub fn reply(stream: &TcpStream, status: u16, body: &[u8]) {
    reply_with(stream, (status, ""), body);
}

/// Like [`reply`], with extra `headers`, each ending in CRLF.
pub fn reply_with(mut stream: &TcpStream, (status, headers): (u16, &str), body: &[u8]) {
    let head = format!(
        "HTTP/1.1 {status} X\r\n{headers}Content-Length: {}\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(&[head.as_bytes(), body].concat());
}

fn read(stream: &TcpStream) -> Option<Asked> {
    let mut reader = BufReader::new(stream);
    let lines = reader.by_ref().lines().map_while(Result::ok);
    let mut lines = lines.take_while(|line| !line.is_empty());
    let target = lines.next()?.split_whitespace().nth(1)?.to_string();
    let named = lines.filter_map(|line| {
        let (name, value) = line.split_once(':')?;
        Some((name.to_ascii_lowercase(), value.trim().to_string()))
    });
    let headers: HashMap<String, String> = named.collect();
    let length = headers.get("content-length").and_then(|v| v.parse().ok());
    let mut body = Vec::new();
    reader
        .take(length.unwrap_or(0))
        .read_to_end(&mut body)
        .ok()?;
    let body = String::from_utf8_lossy(&body).into_owned();
    Some(Asked {
        target,
        headers,
        body,
    })
}
