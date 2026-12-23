use std::cmp::Ordering;

use super::Judged;

/// Orders two releases, `Greater` meaning `a` is the better one: quality, then
/// format score, revision, the profile's preferred protocol, how many episodes
/// one grab covers, the indexer's priority, seeders, and how close the size is
/// to the preferred one. Seeders only decide between two releases that both
/// report them.
pub fn rank(a: &Judged, b: &Judged) -> Ordering {
    let (ea, eb) = (&a.evaluation, &b.evaluation);
    ea.quality_rank
        .cmp(&eb.quality_rank)
        .then(ea.format_score.cmp(&eb.format_score))
        .then(ea.revision.cmp(&eb.revision))
        .then(a.preferred_protocol.cmp(&b.preferred_protocol))
        .then(a.episode_count.cmp(&b.episode_count))
        .then(a.indexer_priority.cmp(&b.indexer_priority))
        .then(by_swarm(a.seeders, b.seeders, seeder_bucket))
        .then(size_distance(b).cmp(&size_distance(a)))
        .then(by_swarm(a.seeders, b.seeders, |n| n))
}

fn by_swarm<K: Ord>(a: Option<u32>, b: Option<u32>, key: impl Fn(u32) -> K) -> Ordering {
    match (a, b) {
        (Some(a), Some(b)) => key(a).cmp(&key(b)),
        _ => Ordering::Equal,
    }
}

fn seeder_bucket(seeders: u32) -> u8 {
    match seeders {
        0 => 0,
        1..=4 => 1,
        5..=19 => 2,
        20..=49 => 3,
        _ => 4,
    }
}

fn size_distance(judged: &Judged) -> u64 {
    match (judged.size_bytes, judged.preferred_bytes) {
        (Some(size), Some(preferred)) => size.abs_diff(preferred),
        (Some(size), None) => u64::MAX - size,
        (None, _) => u64::MAX,
    }
}
