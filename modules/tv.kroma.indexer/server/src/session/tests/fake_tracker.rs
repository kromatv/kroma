use std::io::{BufRead as _, BufReader, Read as _, Write as _};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};

use super::site::session_over;
use crate::session::Session;
use crate::IndexerConfig;

pub(super) type Pages = &'static [(&'static str, &'static str)];

pub(super) struct FakeTracker {
    pub(super) base: String,
    asked: Arc<Mutex<Vec<String>>>,
}

impl FakeTracker {
    pub(super) fn serving(pages: Pages) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}/", listener.local_addr().unwrap());
        let asked = Arc::new(Mutex::new(Vec::new()));
        let recorded = Arc::clone(&asked);
        std::thread::spawn(move || {
            for stream in listener.incoming().flatten() {
                answer(stream, pages, &recorded);
            }
        });
        FakeTracker { base, asked }
    }

    pub(super) fn session(&self, definition: &str) -> (Session, kroma::testing::TempDir) {
        let yaml = format!("id: demo\nname: Demo\ncaps: {{}}\n{definition}");
        let settings = [("username", "alice"), ("cookie", "sid=pasted")];
        let cfg = IndexerConfig {
            base_url: self.base.clone(),
            settings: settings
                .map(|(name, value)| (name.to_string(), value.to_string()))
                .into(),
        };
        session_over(&yaml, cfg, "idx-fake-tracker")
    }

    pub(super) fn asked(&self) -> Vec<String> {
        self.asked.lock().unwrap().clone()
    }
}

fn answer(mut stream: TcpStream, pages: Pages, asked: &Mutex<Vec<String>>) {
    let mut reader = BufReader::new(stream.try_clone().unwrap());
    let mut head = String::new();
    while reader.read_line(&mut head).unwrap_or(0) > 2 {}
    let header = |name: &str| {
        head.lines()
            .filter_map(|line| line.split_once(": "))
            .find(|(known, _)| known.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.to_string())
    };
    let length = header("content-length").map_or(0, |length| length.parse().unwrap());
    let mut form = vec![0; length];
    reader.read_exact(&mut form).unwrap();
    let request = head.split(" HTTP/").next().unwrap_or_default();
    let cookie = header("cookie").unwrap_or_default();
    let form = String::from_utf8(form).unwrap();
    asked
        .lock()
        .unwrap()
        .push(format!("{request} {form} {cookie}").trim().to_string());
    let page = pages
        .iter()
        .find(|(known, _)| *known == request)
        .map_or("", |(_, page)| page);
    let _ = write!(
        stream,
        "HTTP/1.1 200 OK\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{page}",
        page.len()
    );
}
