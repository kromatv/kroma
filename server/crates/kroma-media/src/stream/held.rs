use std::convert::Infallible;

use axum::body::{Body, Bytes};
use futures_util::stream;

use super::CHUNK_BYTES;
use crate::ByteMeter;

/// A body of what is already in memory, one piece after the other and none of it
/// copied. It counts into `meter` what is taken from it.
pub(crate) fn held_body<M: ByteMeter>(pieces: Vec<Vec<u8>>, meter: M) -> Body {
    let chunks = pieces.into_iter().map(Bytes::from).flat_map(chunks);
    Body::from_stream(stream::iter(chunks.map(move |chunk| {
        meter.add(chunk.len() as u64);
        Ok::<_, Infallible>(chunk)
    })))
}

fn chunks(mut piece: Bytes) -> impl Iterator<Item = Bytes> {
    std::iter::from_fn(move || {
        let next = piece.split_to(piece.len().min(CHUNK_BYTES));
        (!next.is_empty()).then_some(next)
    })
}

#[cfg(test)]
mod tests;
