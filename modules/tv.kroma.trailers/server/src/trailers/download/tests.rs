use super::*;

use std::collections::VecDeque;
use std::sync::Mutex;

use kroma::testing::{temp_dir, TempDir};
use serde_json::Value;

struct Scripted {
    bodies: Mutex<VecDeque<Option<&'static str>>>,
    asked: Mutex<Vec<String>>,
}

impl Web for Scripted {
    fn post_json(&self, _: &str, _: &[(&str, String)], _: &Value) -> Result<Value> {
        bail!("a download posts nothing")
    }

    fn download(&self, url: &str, user_agent: &str, dest: &Path) -> Result<()> {
        self.asked
            .lock()
            .unwrap()
            .push(format!("{user_agent} {url}"));
        match self.bodies.lock().unwrap().pop_front().flatten() {
            Some(body) => Ok(fs::write(dest, body)?),
            None => bail!("the connection dropped"),
        }
    }

    fn profiles(&self, _: &str) -> Result<String> {
        bail!("a download reads no profile")
    }
}

fn answering(bodies: &[Option<&'static str>]) -> Scripted {
    Scripted {
        bodies: Mutex::new(bodies.iter().copied().collect()),
        asked: Mutex::new(Vec::new()),
    }
}

fn format(url: &str, length: &str) -> Format {
    Format {
        url: Some(url.to_string()),
        content_length: Some(length.to_string()),
        ..Format::default()
    }
}

fn downloaded(web: &Scripted, format: &Format) -> (TempDir, Result<String>) {
    let dir = temp_dir("trailers-download");
    let dest = dir.path().join("video.mp4");
    let downloads = Downloads {
        web,
        user_agent: "UA",
        chunk_bytes: 4,
    };
    let result = downloads
        .stream(format, &dest)
        .and_then(|()| Ok(fs::read_to_string(&dest)?));
    (dir, result)
}

#[test]
fn a_stream_is_put_back_together_from_its_ranges() {
    let web = answering(&[Some("abcd"), Some("efgh"), Some("i")]);

    let (dir, stream) = downloaded(&web, &format("https://video/play?itag=1", "9"));

    assert_eq!(stream.unwrap(), "abcdefghi");
    assert_eq!(
        *web.asked.lock().unwrap(),
        [
            "UA https://video/play?itag=1&range=0-3",
            "UA https://video/play?itag=1&range=4-7",
            "UA https://video/play?itag=1&range=8-8",
        ]
    );
    assert!(!dir.path().join("part").exists());
}

#[test]
fn an_address_with_no_query_gets_one() {
    let web = answering(&[Some("ab")]);

    let (_dir, stream) = downloaded(&web, &format("https://video/play", "2"));

    assert_eq!(stream.unwrap(), "ab");
    assert_eq!(
        *web.asked.lock().unwrap(),
        ["UA https://video/play?range=0-1"]
    );
}

#[test]
fn a_range_that_fails_or_comes_back_short_is_asked_for_again() {
    let web = answering(&[None, Some("ab"), Some("abc")]);

    let (_dir, stream) = downloaded(&web, &format("https://video/play", "3"));

    assert_eq!(stream.unwrap(), "abc");
}

#[test]
fn a_range_is_given_up_after_three_attempts_with_the_last_reason() {
    let short = answering(&[None, None, Some("ab"), Some("abc")]);
    let dropped = answering(&[Some("ab"), Some("ab"), None, Some("abc")]);

    let refusals = [short, dropped].map(|web| {
        let (_dir, stream) = downloaded(&web, &format("https://video/play", "3"));
        stream.unwrap_err().to_string()
    });

    assert_eq!(
        refusals,
        [
            "a range of 3 bytes came back as 2",
            "the connection dropped"
        ]
    );
}

#[test]
fn a_stream_with_no_address_or_no_length_is_refused() {
    let web = answering(&[]);
    let nowhere = Format {
        url: None,
        ..format("", "3")
    };

    let refusals = [nowhere, format("https://video/play", "")]
        .map(|format| downloaded(&web, &format).1.unwrap_err().to_string());

    assert_eq!(
        refusals,
        ["the format has no address", "the format has no length"]
    );
}

#[test]
fn a_stream_over_a_gigabyte_is_refused_before_any_request() {
    let web = answering(&[]);

    let refusals = ["1073741824", "1073741825"].map(|length| {
        let (_dir, stream) = downloaded(&web, &format("https://video/play", length));
        stream.unwrap_err().to_string()
    });

    assert_eq!(
        refusals,
        [
            "the connection dropped",
            "a stream of 1073741825 bytes is larger than a trailer"
        ]
    );
    assert_eq!(web.asked.lock().unwrap().len(), 3);
}
