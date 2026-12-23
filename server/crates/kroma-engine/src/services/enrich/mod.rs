//! Background TMDB enrichment: resolve poster / backdrop / overview / IDs for
//! every movie and show after a scan and write them into the DB, on a small
//! pool of threads so a large library never blocks startup or `/api/scan`.

mod after_scan;
mod engine;
mod episodes;
mod jobs;
mod lang;
mod pass;
mod pins;
mod process;
mod run;
mod seasons;

pub use pass::EnrichSummary;
pub use run::{enrich_one, maybe_spawn, run_tracked};

#[cfg(test)]
mod tests;
