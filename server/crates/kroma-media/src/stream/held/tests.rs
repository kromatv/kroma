use axum::body::to_bytes;
use futures_util::StreamExt;

use super::super::testing::Delivered;
use super::*;

#[tokio::test]
async fn pieces_are_given_one_after_the_other_and_each_byte_is_counted() {
    let delivered = Delivered::default();
    let long = vec![7; CHUNK_BYTES + 5];
    let pieces = vec![b"one".to_vec(), Vec::new(), long.clone()];

    let body = held_body(pieces, delivered.clone());

    let read = to_bytes(body, usize::MAX).await.expect("read the body");
    assert_eq!(read, [&b"one"[..], &long].concat());
    assert_eq!(delivered.read(), 3 + long.len() as u64);
}

#[tokio::test]
async fn what_a_viewer_leaves_is_not_counted() {
    let delivered = Delivered::default();
    let mut chunks = held_body(vec![vec![7; 3 * CHUNK_BYTES]], delivered.clone()).into_data_stream();

    let first = chunks.next().await.expect("a chunk").expect("its bytes");
    drop(chunks);

    assert_eq!(first.len(), CHUNK_BYTES);
    assert_eq!(delivered.read(), CHUNK_BYTES as u64);
}

#[tokio::test]
async fn a_piece_is_given_from_where_it_is() {
    let piece = vec![7; 10];
    let there = piece.as_ptr();
    let mut chunks = held_body(vec![piece], Delivered::default()).into_data_stream();

    let first = chunks.next().await.expect("a chunk").expect("its bytes");

    assert_eq!(first.as_ptr(), there);
}
