//! What the files a playlist names are answered with. Most are not what ffmpeg
//! wrote under that name, but some of it, or several of them in one.

use std::sync::Arc;

use super::covered::Answer;
use super::cut::segments_of;
use super::listing::{Detail, listed, listed_after};
use super::naming::{INIT, content_type, is_safe_name, seg_name, seg_span};
use super::part::Part;
use super::prelude::{piece_of, rest_named};
use super::produced::PLAYLIST;
use super::session::{Session, Sessions};
use super::shelf::Whole;

impl Sessions {
    pub async fn file(&self, key: &str, name: &str) -> Option<(Vec<u8>, &'static str)> {
        let (pieces, content_type) = self.pieces(key, name).await?;
        Some((pieces.concat(), content_type))
    }

    /// What `name` is made of, one after the other. A finished playlist gains
    /// `#EXT-X-ENDLIST` so it becomes seekable VOD; a not-yet-produced segment is
    /// polled for until ffmpeg flushes it.
    pub(super) async fn pieces(
        &self,
        key: &str,
        name: &str,
    ) -> Option<(Vec<Vec<u8>>, &'static str)> {
        if !is_safe_name(name) {
            return None;
        }
        let (session, answer) = self.serving_session(key).await?;
        if let Some(last) = last_segment_of(name) {
            session.window.reach(last);
        }
        session.touch().await;
        let pieces = match seg_span(name) {
            Some(span) => session.segments(span, answer.as_ref()).await?,
            None => vec![session.bytes_of(name, answer.as_ref()).await?],
        };
        Some((pieces, content_type(name)))
    }

    pub(super) async fn starts_at(&self, key: &str, name: &str) -> Option<f64> {
        let first = seg_name(*seg_span(name)?.start());
        let (session, _) = self.serving_session(key).await?;
        let written = session.shelf.text(PLAYLIST).await?;
        let segments = segments_of(&written);
        let asked = segments.iter().find(|segment| segment.name == first)?;
        Some(session.start.secs() + asked.starts_at())
    }
}

impl Session {
    pub(super) async fn bytes_of(&self, name: &str, answer: Option<&Answer>) -> Option<Vec<u8>> {
        if name == INIT {
            return self.init().await;
        }
        match piece_of(name) {
            Some(idx) => self.prelude.as_ref()?.piece(idx).await,
            None => self.cut(name, answer).await,
        }
    }

    async fn cut(&self, name: &str, answer: Option<&Answer>) -> Option<Vec<u8>> {
        let rest = rest_named(name);
        let Some(part) = rest.or_else(|| Part::of_name(name)) else {
            return self.whole(name).await;
        };
        let whole = Whole {
            segment: part.segment,
            is_rest: rest.is_some(),
            answer: answer.cloned(),
        };
        let bytes = self.taken_apart(&whole).await?;
        if part.is_last() {
            self.done_with(&whole);
        }
        Some(part.out_of(&bytes))
    }

    // Nobody is given the prelude any more once the last of what follows it is.
    fn done_with(&self, whole: &Whole) {
        if let Some(in_parts) = self.shelf.in_parts() {
            in_parts.let_go();
        }
        if let Some(prelude) = self.prelude.as_ref().filter(|_| whole.is_rest) {
            prelude.written.shelf.forget();
        }
    }

    async fn taken_apart(&self, whole: &Whole) -> Option<Arc<Vec<u8>>> {
        let Some(in_parts) = self.shelf.in_parts() else {
            return self.prepared(whole).await;
        };
        if let Some(kept) = in_parts.kept(whole) {
            self.window.note(whole.segment);
            return Some(kept);
        }
        let bytes = self.prepared(whole).await?;
        in_parts.keep(whole.clone(), &bytes);
        Some(bytes)
    }

    async fn prepared(&self, whole: &Whole) -> Option<Arc<Vec<u8>>> {
        let segment = self.segment(whole.segment, whole.answer.as_ref()).await?;
        let bytes = match whole.is_rest {
            true => self.prelude.as_ref()?.rest_of(segment).await,
            false => segment,
        };
        Some(Arc::new(bytes))
    }

    async fn whole(&self, name: &str) -> Option<Vec<u8>> {
        let bytes = self.produced(name, None).await?;
        if !name.ends_with(".m3u8") {
            return Some(bytes);
        }
        let written = String::from_utf8_lossy(&bytes).into_owned();
        Some(self.listing(written, Detail::Pieces).await.into_bytes())
    }

    async fn init(&self) -> Option<Vec<u8>> {
        if let Some(prelude) = self.prelude().await {
            return prelude.init().await;
        }
        let init = self.produced(INIT, None).await?;
        Some(self.carried.served(init, None, None).await)
    }

    /// `written` as a player of this session is told of it.
    pub(super) async fn listing(&self, written: String, detail: Detail) -> String {
        let written = self.closed(written).await;
        let prelude = match detail.is_in_parts() {
            true => self.prelude().await,
            false => None,
        };
        match prelude {
            Some(prelude) => listed_after(prelude.playlist(), &written),
            None => listed(&written, detail),
        }
    }

    // A finished remux writes no `#EXT-X-ENDLIST` of its own under an EVENT
    // playlist, and without one the playlist is never seekable VOD to a player.
    pub(super) async fn closed(&self, mut written: String) -> String {
        if self.finished().await {
            written.push_str("#EXT-X-ENDLIST\n");
        }
        written
    }
}

fn last_segment_of(name: &str) -> Option<u64> {
    let part = rest_named(name).or_else(|| Part::of_name(name));
    part.map(|part| part.segment)
        .or_else(|| seg_span(name).map(|span| *span.end()))
}

#[cfg(test)]
mod tests;
