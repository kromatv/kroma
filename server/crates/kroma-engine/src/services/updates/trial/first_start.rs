//! The first start of a build the package installed for itself. One that ends
//! before it has served gives its place back to the build it replaced.

use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{Context, Error, Result};

use super::{forget, read, write, Trial, Word, KEPT, NOTE, WORD};
use crate::config::Config;
use crate::services::settings::build_info;

const REFUSED: &str = ".refused";
const REASON_CHARS: usize = 300;
const SERVED_FOR: Duration = Duration::from_secs(60);
const STARTS_CUT_SHORT: u32 = 2;

/// The running build, until it has shown that it serves here.
#[derive(Debug, Clone)]
pub struct OnTrial {
    dir: PathBuf,
    database: PathBuf,
    trial: Trial,
}

impl OnTrial {
    /// The trial of the running build, when the one before it left a note of it.
    /// A note about another build is removed: that trial is over.
    pub fn of(config: &Config) -> Option<Self> {
        let dir = config.self_update_dir.clone()?;
        let trial = noted(&dir);
        if trial.is_none() {
            forget(&dir);
        }
        Some(Self {
            trial: trial?,
            database: config.db_path(),
            dir,
        })
    }

    /// Whether this build must stop here for the one it replaced to start: the
    /// files of that build are then back in place, and so is a database it reads.
    ///
    /// True when this build said why it could not start, or when two starts of it
    /// were cut short without a word. One alone can be a restart of the device
    /// while a slow disk was still at work.
    pub fn gives_its_place_back(&self) -> bool {
        if self.trial.reason.is_none() && self.trial.starts < STARTS_CUT_SHORT {
            self.note(None);
            return false;
        }
        match self.give_back() {
            Ok(()) => {
                tracing::warn!(
                    previous = self.trial.previous,
                    "this build could not start: going back"
                );
                true
            }
            Err(error) => {
                tracing::error!(
                    "this build could not start, and there is no going back: {error:#}"
                );
                forget(&self.dir);
                false
            }
        }
    }

    /// Notes why this build could not serve, and answers whether starting it
    /// again gives its place back.
    pub fn failed(&self, error: &Error) -> bool {
        let on_trial = noted(&self.dir).is_some();
        if on_trial {
            self.note(Some(short(error)));
        }
        on_trial
    }

    /// Ends the trial once this build has served for a minute.
    pub async fn passes_by_serving(self) {
        tokio::time::sleep(SERVED_FOR).await;
        self.passed();
    }

    /// Ends the trial: there is nothing to go back to any more. What this build
    /// left for the one that replaces it stays.
    pub fn passed(&self) {
        if noted(&self.dir).is_some() {
            forget(&self.dir);
        }
    }

    fn note(&self, reason: Option<String>) {
        let trial = Trial {
            starts: self.trial.starts + 1,
            reason,
            ..self.trial.clone()
        };
        if let Err(error) = write(&self.dir.join(NOTE), &trial) {
            tracing::warn!("the first start of this build was not noted: {error:#}");
        }
    }

    fn give_back(&self) -> Result<()> {
        kroma_db::go_back(&self.database, self.trial.schema, self.trial.database)?;
        self.swap().context("the files of the build before")?;
        let word = Word {
            build: self.trial.build,
            reason: self.trial.reason.clone(),
        };
        write(&self.dir.join(WORD), &word)?;
        forget(&self.dir);
        let _ = std::fs::remove_dir_all(self.dir.join(REFUSED));
        Ok(())
    }

    fn swap(&self) -> Result<()> {
        let kept = self.dir.join(KEPT);
        if kept.is_dir() {
            std::fs::rename(kept, self.build_dir(self.trial.previous))?;
        }
        let refused = self.dir.join(REFUSED);
        let _ = std::fs::remove_dir_all(&refused);
        std::fs::rename(self.build_dir(self.trial.build), refused)?;
        Ok(())
    }

    fn build_dir(&self, build: u64) -> PathBuf {
        self.dir.join(build.to_string())
    }
}

fn noted(dir: &Path) -> Option<Trial> {
    read::<Trial>(&dir.join(NOTE)).filter(|note| note.build == build_info().number)
}

fn short(error: &Error) -> String {
    let told = format!("{error:#}");
    let first = told.lines().next().unwrap_or_default();
    first.chars().take(REASON_CHARS).collect()
}

#[cfg(test)]
mod tests;
