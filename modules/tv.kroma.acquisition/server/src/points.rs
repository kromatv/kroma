//! The contracts of the points this module calls, as their definers publish
//! them: one module per definer, each pinned under `points/`.

pub mod indexer {
    kroma::contract!("tv.kroma.indexer");
}

pub mod torrents {
    kroma::contract!("tv.kroma.torrents");
}
