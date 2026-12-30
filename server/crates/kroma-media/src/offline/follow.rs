use std::io;
use std::sync::Arc;
use std::time::Duration;

use axum::body::{Body, Bytes};
use tokio::fs::File;
use tokio::io::AsyncReadExt;

use super::light::{Taker, is_held};
use super::recipe::Recipe;
use super::store::{Job, Store};
use super::{lock, shelf};
use crate::ByteMeter;

const HELD_BACK: u64 = 4 << 20;
const HELD_BACK_OF_A_LIGHT_ONE: u64 = 1 << 20;
const CHUNK: u64 = 256 << 10;
const NAP: Duration = Duration::from_millis(250);

/// A download read from the file a pass is still writing. The muxer only goes
/// back over its closing index, so everything but the last few megabytes is
/// final as soon as it is written; those follow once the pass has made the
/// file. A pass that fails, or gives way to another, ends the body with an
/// error rather than a short file.
pub struct Follow {
    file: File,
    store: Arc<Store>,
    key: String,
    pass: u64,
    sent: u64,
    held_back: u64,
    made: bool,
    taker: Option<Taker>,
}

pub(super) enum Pass {
    Writing,
    Made,
    Dropped,
}

impl Follow {
    /// What the file is known by while it is written and once it is made.
    pub fn tag(&self) -> String {
        shelf::tag(&self.key, self.pass)
    }

    /// Waits for the pass to end, whether or not it made the file.
    pub async fn ended(&self) {
        while matches!(self.store.pass_of(&self.key, self.pass), Pass::Writing) {
            tokio::time::sleep(NAP).await;
        }
    }

    /// The whole file as a chunked response body, metered into `meter`.
    pub fn into_body<M: ByteMeter>(self, meter: M) -> Body {
        let chunks = futures_util::stream::try_unfold((self, meter), |(mut follow, meter)| async {
            let Some(chunk) = follow.next_chunk().await? else {
                return Ok::<_, io::Error>(None);
            };
            meter.add(chunk.len() as u64);
            Ok(Some((chunk, (follow, meter))))
        });
        Body::from_stream(chunks)
    }

    async fn next_chunk(&mut self) -> io::Result<Option<Bytes>> {
        self.taker.iter_mut().for_each(Taker::asks);
        loop {
            let end = self.readable_end().await?;
            if self.sent < end {
                return self.read_to(end).await.map(Some);
            }
            if self.made {
                return Ok(None);
            }
            self.taker.iter().for_each(Taker::waits);
            tokio::time::sleep(NAP).await;
        }
    }

    async fn readable_end(&mut self) -> io::Result<u64> {
        if !self.made {
            self.made = match self.store.pass_of(&self.key, self.pass) {
                Pass::Writing => false,
                Pass::Made => true,
                Pass::Dropped => return Err(io::Error::other("the download was not made")),
            };
        }
        let len = self.file.metadata().await?.len();
        Ok(if self.made {
            len
        } else {
            len.saturating_sub(self.held_back)
        })
    }

    async fn read_to(&mut self, end: u64) -> io::Result<Bytes> {
        let want = (end - self.sent).min(CHUNK);
        let mut chunk = Vec::with_capacity(usize::try_from(want).unwrap_or(0));
        (&mut self.file).take(want).read_to_end(&mut chunk).await?;
        self.sent += chunk.len() as u64;
        self.taker.iter_mut().for_each(|taker| taker.handed(chunk.len()));
        let read = (!chunk.is_empty()).then(|| Bytes::from(chunk));
        read.ok_or_else(|| io::ErrorKind::UnexpectedEof.into())
    }
}

impl Store {
    pub(super) fn writing(self: &Arc<Self>, recipe: &Recipe) -> Option<Follow> {
        let key = shelf::key(recipe)?;
        let jobs = lock(&self.jobs);
        let Some(Job::Running {
            pass: Some(pass),
            light,
            ..
        }) = jobs.get(&key)
        else {
            return None;
        };
        if light.is_some() && is_held() {
            return None;
        }
        let file = std::fs::File::open(shelf::written(&self.root, &key, *pass)).ok()?;
        Some(Follow {
            file: File::from_std(file),
            store: Arc::clone(self),
            pass: *pass,
            key,
            sent: 0,
            held_back: match light {
                Some(_) => HELD_BACK_OF_A_LIGHT_ONE,
                None => HELD_BACK,
            },
            made: false,
            taker: light.as_ref().map(|interest| interest.follow()),
        })
    }

    fn pass_of(&self, key: &str, pass: u64) -> Pass {
        match lock(&self.jobs).get(key) {
            None => Pass::Made,
            Some(Job::Running { pass: now, .. }) if *now == Some(pass) => Pass::Writing,
            Some(_) => Pass::Dropped,
        }
    }
}

#[cfg(test)]
mod tests;
