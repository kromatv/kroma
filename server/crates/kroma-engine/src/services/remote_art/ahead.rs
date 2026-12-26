use std::path::Path;

use tokio::runtime::Handle;
use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use super::{picture, Art, FOLDER};
use crate::infra::image::PUBLIC_PREFIX;
use crate::infra::workers::share_out;

const PICTURES: usize = 24;
const WIDEST_IN_A_LIST: u32 = 500;
const AT_ONCE: usize = 6;

static ANSWERS: Semaphore = Semaphore::const_new(2);

/// The images of the provider that `answer`, a JSON answer [`super::rewrite`]
/// signed with `key`, names first, each once: the posters and portraits of a
/// list, and one wide picture, as a page shows no more than one at first.
pub fn first_named_in<'a>(key: &'a str, answer: &'a str) -> Vec<Art<'a>> {
    let mut named: Vec<Art<'a>> = Vec::new();
    for art in signed_in(key, answer) {
        let wide = art.is_wide() && named.iter().any(Art::is_wide);
        if !wide && !named.contains(&art) {
            named.push(art);
        }
        if named.len() == PICTURES {
            break;
        }
    }
    named
}

/// Reads `named` behind the answer that names them (job `pictures.fetched`),
/// a few at a time, and downloads the ones not kept yet, so that they are at
/// hand when the client asks. Left to the client while two other answers are
/// being done.
pub fn fetch_ahead(data_dir: &Path, provider: &'static str, named: &[Art<'_>]) {
    begin(data_dir, provider, named);
}

fn begin(data_dir: &Path, provider: &'static str, named: &[Art<'_>]) -> Option<JoinHandle<()>> {
    if named.is_empty() {
        return None;
    }
    let permit = ANSWERS.try_acquire().ok()?;
    let named: Vec<(String, String)> = named
        .iter()
        .map(|art| (art.size.to_string(), art.file.to_string()))
        .collect();
    let (data_dir, runtime) = (data_dir.to_path_buf(), Handle::current());
    let fetch = move |(size, file): &(String, String)| {
        runtime.block_on(picture(&data_dir, provider, Art { size, file }));
    };
    Some(tokio::task::spawn_blocking(move || {
        let _permit = permit;
        kroma_perf::job("pictures.fetched", || share_out(&named, AT_ONCE, fetch));
    }))
}

fn signed_in<'a>(key: &'a str, answer: &'a str) -> impl Iterator<Item = Art<'a>> {
    answer.split(PUBLIC_PREFIX).skip(1).filter_map(move |rest| {
        let path = rest[..rest.find('"')?].strip_prefix(FOLDER)?;
        let (signature, art) = path.strip_prefix('/')?.split_once('/')?;
        let (size, file) = art.split_once('/')?;
        Art::parse(size, file).filter(|art| art.signed_by(key, signature))
    })
}

impl Art<'_> {
    fn is_wide(&self) -> bool {
        let width = self.size.strip_prefix('w').and_then(|w| w.parse().ok());
        width.is_none_or(|width: u32| width > WIDEST_IN_A_LIST)
    }
}

#[cfg(test)]
mod tests;
