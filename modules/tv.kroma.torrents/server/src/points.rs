//! The point contracts this module answers and calls, as their files state
//! them: its own, and the indexer's it calls for `.torrent` fetches and names.

pub mod torrents {
    kroma::contract!("tv.kroma.torrents");
}

pub mod indexer {
    kroma::contract!("tv.kroma.indexer");
}
