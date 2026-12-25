//! What the remuxes read leaves the host's page cache behind them. A film goes
//! through it at gigabytes a minute, and kept there it pushes out the database
//! and the pictures every page of the app is made of.

use std::collections::BTreeSet;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::Duration;

use tokio::time::sleep;

use super::session::Sessions;
use crate::page_cache;

const EVERY: Duration = Duration::from_secs(2);

impl Sessions {
    pub(super) fn keep_releasing_films(self: &Arc<Self>) {
        let this = self.clone();
        tokio::spawn(async move {
            loop {
                sleep(EVERY).await;
                this.release_films().await;
            }
        });
    }

    async fn release_films(&self) {
        let films = self.films().await;
        let release = move || films.iter().for_each(|film| page_cache::release_read(film));
        let _ = tokio::task::spawn_blocking(release).await;
    }

    async fn films(&self) -> BTreeSet<PathBuf> {
        let sessions = self.all().await;
        sessions.into_iter().map(|(_, session)| session.input.clone()).collect()
    }
}

#[cfg(test)]
mod tests;
