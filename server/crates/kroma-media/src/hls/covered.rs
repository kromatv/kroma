use std::collections::HashMap;
use std::sync::Arc;

use tokio::sync::Mutex;

use super::cut::{from_the_second, Cut};
use super::key::same_but_the_anchor;
use super::produced::PLAYLIST;
use super::retime::{shift_of, Shift};
use super::session::{Session, Sessions};
use crate::VideoEngine;

pub(super) struct Covered {
    pub(super) answer: Answer,
    pub(super) session: Arc<Session>,
    pub(super) playlist: String,
    pub(super) start: f64,
}

#[derive(Clone, Debug, PartialEq)]
pub(super) struct Answer {
    pub(super) key: String,
    pub(super) shift: Shift,
    pub(super) first: u64,
}

impl Answer {
    fn of(key: String, shift: Shift, cut: &Cut) -> Self {
        Self {
            key,
            shift,
            first: cut.sequence,
        }
    }
}

#[derive(Default)]
pub(super) struct Serving(Mutex<HashMap<String, Answer>>);

impl Serving {
    pub(super) async fn answering(&self, asked: &str) -> Option<Answer> {
        self.0.lock().await.get(asked).cloned()
    }

    pub(super) async fn note(&self, asked: &str, answer: Answer) {
        self.0.lock().await.insert(asked.to_string(), answer);
    }

    pub(super) async fn forget(&self, asked: &str) {
        self.0.lock().await.remove(asked);
    }

    pub(super) async fn keep_only(&self, live: &HashMap<String, Arc<Session>>) {
        self.0
            .lock()
            .await
            .retain(|_, answer| live.contains_key(&answer.key));
    }
}

impl Sessions {
    /// A key that has a session of its own is answered out of it, because that
    /// is where its segment names are served from. A sibling answers only a key
    /// with none, and once one has answered it keeps answering: a second ffmpeg
    /// at this anchor would write the names the viewer is already reading.
    pub(super) async fn reuse(
        &self,
        key: &str,
        anchor: f64,
        engine: VideoEngine,
    ) -> Option<Covered> {
        if self.inner.lock().await.contains_key(key) {
            return None;
        }
        match self.noted(key, anchor).await {
            Some(noted) => Some(noted),
            None => self.covering(key, anchor, engine).await,
        }
    }

    async fn noted(&self, key: &str, anchor: f64) -> Option<Covered> {
        let noted = self.serving.answering(key).await?;
        let session = self.inner.lock().await.get(&noted.key).cloned()?;
        let cut = listed_cut(&session, anchor).await?;
        Some(covered(noted, session, cut))
    }

    async fn covering(&self, key: &str, anchor: f64, engine: VideoEngine) -> Option<Covered> {
        let mut siblings: Vec<(String, Arc<Session>)> = {
            let map = self.inner.lock().await;
            map.iter()
                .filter(|(other, _)| other.as_str() != key && same_but_the_anchor(other, key))
                .map(|(other, session)| (other.clone(), session.clone()))
                .collect()
        };
        siblings.retain(|(_, session)| {
            session.start.secs() <= anchor && session.is_given_to(engine)
        });
        siblings.sort_by(|(_, a), (_, b)| b.start.secs().total_cmp(&a.start.secs()));
        for (other, session) in siblings {
            if let Some((cut, shift)) = whole_cut(&session, anchor).await {
                return Some(covered(Answer::of(other, shift, &cut), session, cut));
            }
        }
        None
    }
}

fn covered(answer: Answer, session: Arc<Session>, cut: Cut) -> Covered {
    Covered {
        start: session.start.clock() + answer.shift.seconds(),
        answer,
        session,
        playlist: cut.playlist,
    }
}

async fn listed_cut(session: &Session, anchor: f64) -> Option<Cut> {
    let playlist = session.shelf.text(PLAYLIST).await?;
    from_the_second(&playlist, anchor - session.start.secs())
}

async fn whole_cut(session: &Session, anchor: f64) -> Option<(Cut, Shift)> {
    let cut = listed_cut(session, anchor).await?;
    let is_kept = !session.window.is_pruned(cut.sequence);
    let shift = shift_of(&session.shelf, &cut.first).await?;
    is_kept.then_some((cut, shift))
}

#[cfg(test)]
mod tests;
