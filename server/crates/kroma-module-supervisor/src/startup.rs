//! Bringing up the installed modules when the server starts.

use std::sync::{Mutex, PoisonError};

use super::Supervisor;

const AT_ONCE: usize = 4;

type Wanted<'a> = &'a (dyn Fn(&str) -> bool + Sync);

impl Supervisor {
    /// Opens the socket of every module that is `enabled` and that an earlier
    /// start compiled, so that a call made before [`Self::spawn_enabled`] has
    /// brought it up waits for it. A module that is compiled first would keep the
    /// caller too long: it reads as not running until it is up.
    pub fn expect_enabled(&self, enabled: Wanted<'_>) {
        for id in self.compiled_first(enabled).0 {
            if let Err(error) = self.open_door(&id) {
                tracing::warn!(module = %id, error = %format!("{error:#}"), "no call waits for this module to start");
            }
        }
    }

    /// Starts every module that is `enabled`, and returns once each one is up or
    /// was refused: side by side those an earlier start compiled, then the others
    /// in turn, each compiled on every core. Blocking: call it off the async
    /// runtime.
    pub fn spawn_enabled(&self, enabled: Wanted<'_>) {
        let (compiled, others) = self.compiled_first(enabled);
        let waiting = Mutex::new(compiled.into_iter());
        let next = || waiting.lock().unwrap_or_else(PoisonError::into_inner).next();
        std::thread::scope(|threads| {
            for _ in 0..AT_ONCE {
                threads.spawn(|| {
                    while let Some(id) = next() {
                        self.bring_up(&id, enabled);
                    }
                });
            }
        });
        for id in others {
            self.bring_up(&id, enabled);
        }
    }

    fn compiled_first(&self, enabled: Wanted<'_>) -> (Vec<String>, Vec<String>) {
        self.installed_ids()
            .into_iter()
            .filter(|id| enabled(id))
            .partition(|id| self.is_compiled(id))
    }

    // An install waits for the modules starting now, and what an operator asked of
    // this one while it started is what it ends as.
    fn bring_up(&self, id: &str, enabled: Wanted<'_>) {
        let _no_install = self.replacing.read().unwrap_or_else(PoisonError::into_inner);
        if enabled(id) && !self.is_closing() {
            self.start_or_say_why_not(id);
        }
        self.close_door(id);
        if !enabled(id) {
            self.stop(id);
        }
    }

    fn start_or_say_why_not(&self, id: &str) {
        if let Err(error) = self.start_installed(id) {
            tracing::error!(module = %id, error = %format!("{error:#}"), "module not started");
            // Also on the module's own channel: a module that never came up is
            // the first thing looked for in Admin > Journaux, and the core log is
            // not where it is looked for.
            self.say(id, &format!("ERROR module did not start: {error:#}"));
        }
    }
}

#[cfg(not(unix))]
impl Supervisor {
    fn is_compiled(&self, _id: &str) -> bool {
        false
    }

    fn open_door(&self, _id: &str) -> anyhow::Result<()> {
        Ok(())
    }

    pub(crate) fn close_door(&self, _id: &str) {}
}
