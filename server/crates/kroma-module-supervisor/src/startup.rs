//! Bringing up the installed modules when the server starts.

use std::sync::{Mutex, PoisonError};

use super::Supervisor;

const AT_ONCE: usize = 4;

type Wanted<'a> = &'a (dyn Fn(&str) -> bool + Sync);

impl Supervisor {
    /// Opens the socket of every installed module that is `enabled`, so that a
    /// call made before [`Self::spawn_enabled`] has brought it up waits for it. It
    /// reads the names of their folders and nothing in them: a server's first
    /// answers wait for this.
    pub fn expect_enabled(&self, enabled: Wanted<'_>) {
        for id in self.folders_of_modules().filter(|id| enabled(id)) {
            if let Err(error) = self.open_door(&id) {
                tracing::warn!(module = %id, error = %format!("{error:#}"), "no call waits for this module to start");
            }
        }
    }

    /// Starts every module that is `enabled`, and returns once each one is up or
    /// was refused: side by side those an earlier start compiled, then the others
    /// in turn, each compiled on every core. Those keep a caller too long, so they
    /// read as not running until they are up. Blocking: call it off the async
    /// runtime.
    pub fn spawn_enabled(&self, enabled: Wanted<'_>) {
        let (compiled, others) = self.sorted(enabled);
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

    // No install meanwhile: its module's own socket would close with those of the others.
    fn sorted(&self, enabled: Wanted<'_>) -> (Vec<String>, Vec<String>) {
        let _no_install = self.replacing.read().unwrap_or_else(PoisonError::into_inner);
        let wanted = self.installed_ids().into_iter().filter(|id| enabled(id));
        let sorted: (Vec<String>, Vec<String>) = wanted.partition(|id| self.is_compiled(id));
        self.keep_open_only(&sorted.0);
        sorted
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

    fn keep_open_only(&self, _ids: &[String]) {}

    pub(crate) fn close_door(&self, _id: &str) {}
}
